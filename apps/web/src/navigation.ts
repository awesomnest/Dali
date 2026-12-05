export const destinations = ['plan','shopping','recipes','inventory','preparation','feedback','catalogue','settings','household','monet'] as const;
export type Destination = typeof destinations[number];
export function destinationFromPath(path: string): Destination {
  const segment = path.split('/').filter(Boolean)[0];
  return destinations.find(item => item === segment) ?? 'plan';
}
