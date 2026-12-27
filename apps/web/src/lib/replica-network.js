// Three real Yjs replicas of one page (two devices and a server) connected by a simulated
// network with latency. Each device can be taken offline: its edits stay on it, counted, and are
// exchanged with the server when it reconnects (state vectors, exactly what each side lacks).
// Used by the sign-in explainer, the landing page's demo, and the landing page's story, which
// drives it with scripted typing. Nothing here leaves the page.
import * as Y from 'yjs';

export const DEVICES = ['laptop', 'phone'];

/**
 * The parts of a replica's text that another replica has not received: its characters whose
 * Yjs IDs lie beyond that replica's state vector. Exact (not a text diff), so edits anywhere in
 * the page are found, however the copies interleave. Uses Yjs item fields (stable in v13).
 * @param {import('yjs').Text} ytext
 * @param {Uint8Array} otherStateVector  Y.encodeStateVector(otherDoc)
 * @returns {[number, number][]}  [from, to) index ranges in ytext's current text
 */
export function unsentRanges(ytext, otherStateVector) {
  const known = Y.decodeStateVector(otherStateVector);
  const ranges = [];
  let index = 0;
  for (let item = ytext._start; item !== null; item = item.right) {
    if (item.deleted || !item.countable) continue;
    const length = item.length;
    const firstUnknown = Math.max(0, (known.get(item.id.client) ?? 0) - item.id.clock);
    if (firstUnknown < length) {
      const from = index + firstUnknown;
      const last = ranges[ranges.length - 1];
      if (last && last[1] === from) last[1] = index + length;
      else ranges.push([from, index + length]);
    }
    index += length;
  }
  return ranges;
}

/**
 * @param {{ seed?: string, latency?: number }} options
 */
export function createReplicaNetwork({ seed = '', latency = 140 } = {}) {
  const listeners = new Set();
  const timers = new Set();
  const state = {
    docs: null,
    online: { laptop: true, phone: true },
    unsent: { laptop: 0, phone: 0 },
    generation: 0,
    latency,
  };
  let detach = () => {};

  /** Listeners get (kind, device?): 'update' | 'reset' | 'offline' | 'online' | 'reconnecting'. */
  const changed = (kind, device) => listeners.forEach((listener) => listener(kind, device));

  function later(fn) {
    if (state.latency <= 0) {
      fn();
      return;
    }
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, state.latency);
    timers.add(timer);
  }

  function wire(docs) {
    const generation = state.generation;
    const handlers = [];
    const onServer = (update, origin) => {
      for (const device of DEVICES) {
        if (origin?.from === device || !state.online[device]) continue;
        later(() => generation === state.generation && state.online[device] && Y.applyUpdate(docs[device], update, 'net'));
      }
      changed('update');
    };
    docs.server.on('update', onServer);
    handlers.push(() => docs.server.off('update', onServer));
    for (const device of DEVICES) {
      const onDevice = (update, origin) => {
        if (origin !== 'net') {
          if (state.online[device]) {
            // A delivery that finds the device offline was dropped in flight; reconnecting resends it.
            later(() => generation === state.generation && state.online[device] && Y.applyUpdate(docs.server, update, { from: device }));
          } else {
            state.unsent[device] += 1;
          }
        }
        changed('update');
      };
      docs[device].on('update', onDevice);
      handlers.push(() => docs[device].off('update', onDevice));
    }
    return () => handlers.forEach((off) => off());
  }

  const network = {
    get docs() {
      return state.docs;
    },
    get online() {
      return state.online;
    },
    get unsent() {
      return state.unsent;
    },
    /** Increases on every reset: views bound to the previous replicas must rebind. */
    get generation() {
      return state.generation;
    },

    /** Fresh replicas, all online and identical, holding `text`. */
    reset(text = seed) {
      timers.forEach(clearTimeout);
      timers.clear();
      detach();
      state.generation += 1;
      const docs = { laptop: new Y.Doc(), server: new Y.Doc(), phone: new Y.Doc() };
      docs.server.getText('page').insert(0, text);
      const initial = Y.encodeStateAsUpdate(docs.server);
      Y.applyUpdate(docs.laptop, initial, 'net');
      Y.applyUpdate(docs.phone, initial, 'net');
      state.docs = docs;
      state.online = { laptop: true, phone: true };
      state.unsent = { laptop: 0, phone: 0 };
      detach = wire(docs);
      changed('reset');
    },

    setOnline(device, value) {
      if (state.online[device] === value) return;
      state.online = { ...state.online, [device]: value };
      if (value) {
        // Announced before the exchange, while each replica still shows what the other lacks.
        changed('reconnecting', device);
        const { docs } = state;
        // Reconnecting: exchange exactly what each side is missing; then every copy is in register.
        Y.applyUpdate(docs.server, Y.encodeStateAsUpdate(docs[device], Y.encodeStateVector(docs.server)), { from: device });
        Y.applyUpdate(docs[device], Y.encodeStateAsUpdate(docs.server, Y.encodeStateVector(docs[device])), 'net');
        state.unsent = { ...state.unsent, [device]: 0 };
      }
      changed(value ? 'online' : 'offline', device);
    },

    /** Inserts text on a device as its owner typing would. Returns the index after the insert. */
    insert(device, index, text) {
      const ytext = state.docs[device].getText('page');
      const at = Math.max(0, Math.min(index, ytext.length));
      ytext.insert(at, text);
      return at + text.length;
    },

    text(replica) {
      return state.docs[replica].getText('page').toString();
    },

    /** Runs `fn` with deliveries immediate (for jumping straight to a state). */
    instantly(fn) {
      const previous = state.latency;
      state.latency = 0;
      try {
        fn();
      } finally {
        state.latency = previous;
      }
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Cancels deliveries in flight. */
    stop() {
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };

  network.reset(seed);
  return network;
}
