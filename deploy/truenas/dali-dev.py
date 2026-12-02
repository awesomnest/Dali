#!/usr/bin/env python3
"""Install or update a DALI TrueNAS custom app from the published dev channel."""

import argparse
import base64
import fcntl
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
from urllib.request import Request, urlopen

REPOSITORY = 'awesomnest/Dali'
IMAGE_PREFIX = 'ghcr.io/awesomnest/dali-'
TAG = re.compile(r'dev-([1-9][0-9]*)-([0-9a-f]{12})')
TEMPLATE = Path(__file__).with_name('compose.yaml')


def fetch_json(url):
    request = Request(url, headers={'User-Agent': 'DALI-TrueNAS-dev'})
    with urlopen(request, timeout=30) as response:
        return json.load(response)


def load_manifest(manifest, tag=None):
    match = TAG.fullmatch(manifest['tag'])
    commit = manifest['commit']
    if (not match or (tag is not None and tag != manifest['tag'])
            or not re.fullmatch(r'[0-9a-f]{40}', commit)
            or match[2] != commit[:12] or int(match[1]) != manifest['run']):
        raise ValueError('Invalid dev release manifest')
    if manifest.get('layout') != 'direct-http':
        raise ValueError('This dev release predates direct HTTP. Wait for the next TrueNAS release.')
    images = manifest['images']
    for key in ('db', 'api', 'redis'):
        name = f'{IMAGE_PREFIX}{key}' if key != 'redis' else 'docker.io/library/redis'
        if not re.fullmatch(re.escape(name) + r'@sha256:[0-9a-f]{64}', images[key]):
            raise ValueError(f'Invalid image digest in manifest for {key}')
    return manifest


def latest_manifest():
    releases = fetch_json(f'https://api.github.com/repos/{REPOSITORY}/releases?per_page=100')
    candidates = []
    for release in releases:
        tag = release['tag_name']
        match = TAG.fullmatch(tag)
        if match and release['prerelease'] and not release['draft']:
            candidates.append((int(match[1]), tag))
    if not candidates:
        raise ValueError('No published DALI dev prerelease found')
    _, tag = max(candidates)
    url = f'https://github.com/{REPOSITORY}/releases/download/{tag}/dali-dev.json'
    return load_manifest(fetch_json(url), tag)


def render(manifest, settings=None):
    values = {f'DALI_{key.upper()}_IMAGE': manifest['images'][key]
              for key in ('db', 'api', 'redis')}
    if settings:
        values.update(settings)

    def fill(match):
        value = values.get(match[1])
        if value is None:
            return match[0]
        # All template substitutions are inside double-quoted YAML scalars.
        return json.dumps(str(value).replace('$', '$$'), ensure_ascii=False)[1:-1]

    template = TEMPLATE.read_text(encoding='utf-8')
    return re.sub(r'\$\{(DALI_[A-Z_]+)(?::[^}]+)?\}', fill, template)


def init(directory, args):
    bind = ipaddress.IPv4Address(args.bind)
    if bind.is_unspecified or bind.is_multicast or not 1 <= args.port <= 65535:
        raise ValueError('Supply a specific NAS IPv4 address and a valid port')
    if not re.fullmatch(r'[a-z](?:[-a-z0-9]{0,38}[a-z0-9])?', args.app):
        raise ValueError('Invalid TrueNAS app name')
    directory.mkdir(mode=0o700)
    postgres, migrator, runtime, redis = (secrets.token_hex(32) for _ in range(4))
    encryption = base64.b64encode(secrets.token_bytes(32)).decode('ascii')
    env_files = {
        'db.env': {'POSTGRES_USER': 'postgres', 'POSTGRES_DB': 'dali',
                   'POSTGRES_PASSWORD': postgres, 'DALI_MIGRATOR_PASSWORD': migrator,
                   'DALI_RUNTIME_PASSWORD': runtime},
        'migrate.env': {'DATABASE_URL': f'postgresql://dali_migrator:{migrator}@db:5432/dali'},
        'api.env': {'DATABASE_URL': f'postgresql://dali_runtime:{runtime}@db:5432/dali',
                    'REDIS_URL': f'redis://:{redis}@redis:6379',
                    'PRIVACY_ENCRYPTION_KEY': encryption},
        'redis.env': {'REDIS_PASSWORD': redis},
    }
    for filename, variables in env_files.items():
        with (directory / filename).open('x', encoding='utf-8') as file:
            file.writelines(f'{name}={value}\n' for name, value in variables.items())
    (directory / 'local.json').write_text(json.dumps({
        'app': args.app, 'bind': str(bind), 'port': args.port,
    }) + '\n', encoding='utf-8')
    print(f'Created configuration in {directory}')


def render_installation(manifest, directory, local):
    return render(manifest, {
        'DALI_CONFIG_DIR': directory,
        'DALI_BIND_IP': local['bind'], 'DALI_PORT': local['port'],
    })


def deploy(directory, install):
    local = json.loads((directory / 'local.json').read_text(encoding='utf-8'))
    with (directory / '.update-lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print('Another DALI install or update is running')
            return
        state = directory / 'installed.json'
        if install == state.exists():
            raise ValueError('Already installed' if install else 'Run install first')
        manifest = latest_manifest()
        if not install and manifest['run'] <= json.loads(state.read_text())['run']:
            print('DALI dev is up to date')
            return
        yaml = render_installation(manifest, directory, local)
        options = {'custom_compose_config_string': yaml}
        if install:
            options.update(app_name=local['app'], custom_app=True)
            command = ['app.create', json.dumps(options)]
        else:
            command = ['app.update', local['app'], json.dumps(options)]
        subprocess.run(['midclt', 'call', '-job', *command], check=True,
                       stdout=subprocess.DEVNULL)
        (directory / 'installed.yaml').write_text(yaml, encoding='utf-8')
        pending = state.with_suffix('.tmp')
        pending.write_text(json.dumps(manifest) + '\n', encoding='utf-8')
        pending.replace(state)
        print(f"Deployed {manifest['tag']} to {local['app']}")


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest='action', required=True)
    release = actions.add_parser('release-yaml')
    release.add_argument('manifest', type=Path)
    setup = actions.add_parser('init')
    setup.add_argument('directory', type=Path)
    setup.add_argument('--bind', required=True)
    setup.add_argument('--port', type=int, default=8080)
    setup.add_argument('--app', default='dali-dev')
    for action in ('install', 'update', 'yaml'):
        actions.add_parser(action).add_argument('directory', type=Path)
    args = parser.parse_args()
    if args.action == 'release-yaml':
        print(render(load_manifest(json.loads(args.manifest.read_text()))), end='')
    elif args.action == 'init':
        init(args.directory.resolve(), args)
    else:
        directory = args.directory.resolve(strict=True)
        if args.action == 'yaml':
            local = json.loads((directory / 'local.json').read_text(encoding='utf-8'))
            print(render_installation(latest_manifest(), directory, local), end='')
        else:
            deploy(directory, args.action == 'install')


if __name__ == '__main__':
    try:
        main()
    except subprocess.CalledProcessError:
        sys.exit('TrueNAS app job failed. Check Apps and job logs before retrying.')
    except (OSError, ValueError, KeyError) as error:
        sys.exit(str(error))
