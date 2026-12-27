// The app on two devices: a scene that shows real pictures of it (DeviceStage.jsx), and the facts.
import { WORDS } from './device-scene.js';
import { DeviceStage } from './DeviceStage.jsx';

const FACTS = [
  ['People', 'Make people owners, editors or viewers. You send each one a link that works once, for their email address, within seven days.'],
  ['Writing', 'Headings, lists, checklists, quotes, code and links.'],
  ['Search', 'Finds a word or phrase in the documents you can open. Offline, it searches the titles kept on your device.'],
  ['Trash', 'A document in the trash can be restored until an owner deletes it for good.'],
  ['Installing', 'Chrome, Edge and other browsers built on Chromium can install SyncSpace as an app.'],
  ['Shared computers', 'When you sign out, choose whether your copies stay on the device or are erased.'],
];

export function DevicesSection() {
  return (
    <section id="app" aria-labelledby="app-title" className="ss-app">
      <h2 id="app-title" className="ss-h2">
        The same page on a laptop and a phone
      </h2>
      <p className="ss-app-lede">SyncSpace runs in the browser. In this example, Ana added a line on the phone while it was offline: “{WORDS.text}”.</p>
      <DeviceStage />
      <dl className="ss-facts">
        {FACTS.map(([term, fact]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{fact}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
