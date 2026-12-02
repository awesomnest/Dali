import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('dali_dev', Path(__file__).with_name('dali-dev.py'))
dali = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dali)


def release(run, digit):
    return {
        'run': run, 'tag': f'dev-{run}-{digit * 12}', 'commit': digit * 40,
        'layout': 'direct-http',
        'images': {key: f'ghcr.io/awesomnest/dali-{key}@sha256:{digit * 64}'
                   for key in ('api', 'db')} | {
                       'redis': f'docker.io/library/redis@sha256:{digit * 64}',
                   },
    }


class DevReleaseTest(unittest.TestCase):
    def test_selects_newest_main_run_even_if_older_build_finishes_later(self):
        older, newer = release(4, 'a'), release(5, 'b')
        releases = [{'tag_name': item['tag'], 'prerelease': True, 'draft': False}
                    for item in (older, newer)]
        with patch.object(dali, 'fetch_json', side_effect=[releases, newer]) as fetch:
            self.assertEqual(dali.latest_manifest(), newer)
            self.assertTrue(fetch.call_args.args[0].endswith(f"/{newer['tag']}/dali-dev.json"))

    def test_manifest_cannot_point_to_an_unrelated_registry_or_mutable_tag(self):
        manifest = release(5, 'b')
        manifest['images']['api'] = 'ghcr.io/awesomnest/dali-api:dev'
        with self.assertRaises(ValueError):
            dali.load_manifest(manifest)

    def test_manifest_from_the_proxy_release_is_rejected(self):
        manifest = release(4, 'a')
        del manifest['layout']
        with self.assertRaisesRegex(ValueError, 'predates direct HTTP'):
            dali.load_manifest(manifest)

    def test_update_preserves_release_state_until_truenas_job_succeeds(self):
        older, newer = release(4, 'a'), release(5, 'b')
        with tempfile.TemporaryDirectory() as name:
            directory = Path(name)
            (directory / 'local.json').write_text(json.dumps({
                'app': 'dali-dev', 'bind': '192.0.2.10', 'port': 8080,
            }))
            with patch.object(dali, 'latest_manifest', return_value=older), patch.object(dali.subprocess, 'run') as midclt:
                dali.deploy(directory, install=True)
                self.assertEqual(midclt.call_args.args[0][3], 'app.create')
                dali.deploy(directory, install=False)
                self.assertEqual(midclt.call_count, 1)

            state = directory / 'installed.json'
            with patch.object(dali, 'latest_manifest', return_value=newer), patch.object(dali.subprocess, 'run') as midclt:
                midclt.side_effect = subprocess.CalledProcessError(1, 'midclt')
                with self.assertRaises(subprocess.CalledProcessError):
                    dali.deploy(directory, install=False)
                self.assertEqual(json.loads(state.read_text()), older)
                midclt.side_effect = None
                dali.deploy(directory, install=False)
                request = midclt.call_args.args[0]
                self.assertEqual(request[3:5], ['app.update', 'dali-dev'])
                yaml = json.loads(request[5])['custom_compose_config_string']
                self.assertIn(newer['images']['api'], yaml)
                self.assertNotIn(older['images']['api'], yaml)
                self.assertNotIn('${DALI_', yaml)
                self.assertEqual(json.loads(state.read_text()), newer)
