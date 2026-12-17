/** Share one native hook without resetting another consumer's held keys. */
import type { InputStartResult } from "../shared/app-api";

type InputOwner = "visualizer" | "manual" | "browser";
type InputDriver = {
  permitted: () => boolean;
  prepare: () => Promise<unknown>;
  start: () => void;
  stop: () => void;
};

/** Pending acquisitions can be withdrawn while reading keyboard lock state. */
export const createInputLifecycle = (driver: InputDriver) => {
  const owners = new Map<InputOwner, symbol>();
  let starting: Promise<boolean> | undefined;
  let running = false;

  /** Start exactly once even when two windows request input together. */
  const acquire = async (owner: InputOwner): Promise<InputStartResult> => {
    if (!driver.permitted()) return { started: false, reason: "permission" };
    if (running) {
      owners.set(owner, Symbol());
      return { started: true };
    }
    const ticket = Symbol();
    owners.set(owner, ticket);
    starting ??= driver.prepare().then(() => {
      if (!owners.size) return false;
      driver.start();
      running = true;
      return true;
    }).catch(() => false).finally(() => { starting = undefined; });
    const started = await starting;
    if (owners.get(owner) !== ticket) return { started: false, reason: "cancelled" };
    if (started) return { started: true };
    owners.delete(owner);
    return { started: false, reason: "error" };
  };

  /** Releasing an absent consumer must have no effects on other consumers. */
  const release = (owner: InputOwner): void => {
    owners.delete(owner);
    if (running && !owners.size) {
      running = false;
      driver.stop();
    }
  };

  /** Cancel pending work as well as any live hook. */
  const shutdown = (): void => {
    owners.clear();
    if (running) driver.stop();
    running = false;
  };

  return { acquire, release, shutdown, has: (owner: InputOwner) => owners.has(owner) };
};
