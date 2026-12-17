/** Explicit per-interface IPv4 listeners. No wildcard, proxy or forwarded addresses. */
import { networkInterfaces } from "node:os";
import { isIPv4 } from "node:net";

export type DisplayNetwork = { name: string; address: string; netmask: string };
export const loopback: DisplayNetwork = {
  name: "localhost", address: "127.0.0.1", netmask: "255.255.255.255"
};

/** Limit sharing to the three private IPv4 ranges. */
const isPrivate = (address: string): boolean => isIPv4(address) &&
  /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address);

/** Take a fresh snapshot at start and when checking for interface changes. */
export const displayNetworks = (): DisplayNetwork[] =>
  Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses ?? []).filter(entry =>
      entry.family === "IPv4" && !entry.internal && isPrivate(entry.address)
    ).map(({ address, netmask }) => ({ name, address, netmask }))
  );

/** Restrict peers to the selected subnet in addition to authenticating them. */
export const acceptsPeer = (network: DisplayNetwork, peer: string): boolean => {
  if (network.address === loopback.address) return peer === loopback.address;
  if (!isPrivate(peer)) return false;
  const local = network.address.split(".").map(Number);
  const remote = peer.split(".").map(Number);
  return network.netmask.split(".").every((mask, i) =>
    (local[i] & Number(mask)) === (remote[i] & Number(mask))
  );
};
