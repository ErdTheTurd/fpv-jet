// Room traffic for FPV Jet. Broadcast and presence only, on channels named
// `fpv-jet:<room>`. No database tables. The key is the public publishable key.

const URL = "https://vlubgmlvelzqghlotiex.supabase.co";
const KEY = "sb_publishable_nRs2SxPif7sDkQE3kk0tcA_OW2QTHQG";
const CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.86.0/+esm";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

let clientPromise = null;

function client() {
  if (!clientPromise) {
    clientPromise = import(CDN).then(({ createClient }) => createClient(URL, KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 30 } },
    }));
  }
  return clientPromise;
}

export function roomCode() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return code;
}

export function cleanRoom(raw) {
  return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
}

export function pilotId() {
  const key = "fpvjet.pid";
  try {
    const have = sessionStorage.getItem(key);
    if (have && /^[A-Z0-9]{8}$/.test(have)) return have;
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let id = "";
    for (const b of bytes) id += ALPHABET[b % ALPHABET.length];
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return "LOCAL" + ALPHABET[Date.now() % ALPHABET.length];
  }
}

// Opens `fpv-jet:<code>`. `onRoster(list)` and `onEvent(name, payload)` fire
// after the channel is up. `send` queues until then.
export async function openRoom(code, self, onRoster, onEvent) {
  const room = cleanRoom(code);
  if (room.length !== 4) throw new Error("BAD CODE");
  const topic = "fpv-jet:" + room;
  const supabase = await client();
  const channel = supabase.channel(topic, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: self.id },
    },
  });
  const queue = [];
  let ready = false;

  const publish = (event, payload) => {
    if (!ready) {
      if (queue.length < 30) queue.push([event, payload]);
      return;
    }
    channel.send({ type: "broadcast", event, payload });
  };

  const roster = () => {
    const state = channel.presenceState() || {};
    const list = [];
    for (const [id, metas] of Object.entries(state)) {
      const meta = Array.isArray(metas) ? metas[0] : null;
      if (!meta) continue;
      list.push({
        id,
        callsign: String(meta.callsign || "PILOT").slice(0, 12),
        pilot: meta.pilot || null,
      });
    }
    list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    onRoster(list);
  };

  for (const event of ["state", "shot", "hit", "down", "flare", "chaff", "lock", "bots", "aihit"]) {
    channel.on("broadcast", { event }, ({ payload }) => {
      if (payload) onEvent(event, payload);
    });
  }
  channel.on("presence", { event: "sync" }, roster);
  channel.on("presence", { event: "join" }, roster);
  channel.on("presence", { event: "leave" }, roster);

  const subscribed = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("NO LINK")), 8000);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        clearTimeout(timer);
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        clearTimeout(timer);
        reject(new Error("NO LINK"));
      }
    });
  });

  await subscribed;
  await channel.track({
    callsign: self.callsign,
    pilot: self.pilot,
  });
  ready = true;
  for (const [event, payload] of queue) publish(event, payload);
  queue.length = 0;
  roster();

  return {
    code: room,
    topic,
    send: publish,
    async retack(next) {
      await channel.track({
        callsign: next.callsign,
        pilot: next.pilot,
      });
    },
    async close() {
      ready = false;
      try {
        await channel.untrack();
      } catch {
        /* already gone */
      }
      await supabase.removeChannel(channel);
    },
  };
}
