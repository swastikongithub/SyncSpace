// Reads what each copy on the table says from the replicas themselves. Pure: replicas in, pages
// out, so nothing the table shows can differ from what the copies hold.
import * as Y from 'yjs';
import { unsentRanges } from '../../lib/replica-network.js';
import { SHEET_IDS, SHEET_SPECS } from './sheet-specs.js';

const page = (doc) => doc.getText('page');

/** What each replica has, to find later what a reconnection brought it. */
export function takeStock(network) {
  return Object.fromEntries(Object.entries(network.docs).map(([replica, doc]) => [replica, Y.encodeStateVector(doc)]));
}

/**
 * @param {ReturnType<typeof import('../../lib/replica-network.js').createReplicaNetwork>} network
 * @param {{ carets?: object[], reconnection?: { device: string, before: Record<string, Uint8Array> } | null }} options
 *   reconnection: a device that has just reconnected, and what every replica had until then
 */
export function readPages(network, { carets = [], reconnection = null } = {}) {
  const connected = (device) => device === 'server' || network.online[device];
  return Object.fromEntries(
    SHEET_IDS.map((id) => {
      const { device } = SHEET_SPECS[id];
      const doc = network.docs[device];
      const returning = reconnection?.device === device;
      // A cut-off copy's own changes; or, just reconnected, the ones on their way to the server.
      const server = returning ? reconnection.before.server : Y.encodeStateVector(network.docs.server);
      const unsent = device !== 'server' && (returning || !connected(device)) ? unsentRanges(page(doc), server) : [];
      return [
        id,
        {
          text: page(doc).toString(),
          slipped: unsent.length > 0,
          unsent,
          arriving: reconnection ? unsentRanges(page(doc), reconnection.before[device]) : [],
          // People see each other's carets only while both are connected.
          carets: carets.flatMap(({ who, device: at, position }) => {
            if (at !== device && !(connected(at) && connected(device))) return [];
            const found = Y.createAbsolutePositionFromRelativePosition(position, doc);
            return found ? [{ who, index: found.index }] : [];
          }),
        },
      ];
    }),
  );
}
