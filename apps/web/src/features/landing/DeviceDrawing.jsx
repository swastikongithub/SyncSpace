// The devices drawn in HTML: there from the first paint, and all there is without WebGPU or WebGL.
// Every part is a flat face put where the camera sees it (device-view.js), so the 3D
// scene can take its place without anything moving.
import { FLAG, LAPTOP, layoutFor, MARK, PHONE, SERVER, SERVER_HEIGHT, TAB, WORDS } from './device-scene.js';
import { SHEET_SPECS } from './sheet-specs.js';

const box = ([width, height], unit) => ({ width: width * unit, height: height * unit });

/** The paper beside Ana's new line. */
const Flag = ({ part, unit }) => <span data-face={part} data-wet className="ss-device-flag" style={box([FLAG.width, FLAG.height], unit)} />;

function Tab({ part, sheet, unit, children }) {
  return (
    <span data-face={part} className="ss-device-tab" style={{ ...box([TAB.width, TAB.height], unit), fontSize: unit * 0.04, background: SHEET_SPECS[sheet].tabPaper }}>
      {children}
    </span>
  );
}

function Target({ part, wet, unit }) {
  return (
    <svg data-face={part} data-wet={wet} className="ss-device-printed" viewBox="-100 -100 200 200" style={box([MARK, MARK], unit)}>
      <path d="M-86 0H86M0 -86V86M46 0A46 46 0 1 1 -46 0A46 46 0 1 1 46 0" fill="none" stroke="currentColor" strokeWidth="10" />
    </svg>
  );
}

/** Pictures of the app over one another. `data-share` names the number that shows each. */
function Screens({ device, pictures, theme, all, ...size }) {
  return pictures.map(
    ([file, share], index) =>
      (index === 0 || all) && <img key={file} data-share={share} src={`/landing/${device}-${file}-${theme}.webp`} alt="" loading="lazy" decoding="async" draggable="false" onError={(event) => (event.target.hidden = true)} onLoad={(event) => (event.target.hidden = false)} {...size} />,
  );
}

/** @param {boolean} props.all  whether to load the pictures for the states to come as well */
export function DeviceDrawing({ unit, theme, narrow, all }) {
  const { laptop, phone } = layoutFor(narrow);
  return (
    <>
      <div data-face="line" className="ss-device-line" style={box([phone.x - laptop.mark, 0.026], unit)} />
      <Target part="atLaptop" unit={unit} />
      <Target part="atServer" unit={unit} />
      <Target part="atPhone" unit={unit} />
      <Target part="mark" wet unit={unit} />
      <Tab part="laptopTab" sheet="ana" unit={unit}>
        Ana’s laptop
      </Tab>
      <div data-face="deck" className="ss-device-body ss-device-deck" style={{ ...box([LAPTOP.width, LAPTOP.depth], unit), borderRadius: unit * 0.06 }} />
      <div data-face="lid" className="ss-device-glass" style={{ ...box([LAPTOP.width, LAPTOP.lid], unit), padding: unit * 0.03, borderRadius: unit * 0.05 }}>
        <Screens device="laptop" pictures={[['before'], ['after', 'arrived']]} theme={theme} all={all} width="1620" height="1013" />
      </div>
      <Flag part="laptopFlag" unit={unit} />
      <Tab part="serverTab" sheet="key" unit={unit}>
        <span className="ss-device-carrying" />
        Server
      </Tab>
      <div data-face="serverTop" className="ss-device-body" style={{ ...box([SERVER.width, SERVER.depth], unit), borderRadius: unit * 0.03 }} />
      <div data-face="serverFront" className="ss-device-shelves" style={box([SERVER.width, SERVER_HEIGHT], unit)} />
      <Tab part="phoneTab" sheet="ana" unit={unit}>
        Ana’s phone
      </Tab>
      <div data-face="phone" className="ss-device-glass" style={{ ...box([PHONE.width, PHONE.height], unit), padding: `${unit * 0.014}px ${unit * 0.012}px`, borderRadius: unit * 0.056 }}>
        <Screens device="phone" pictures={[['waiting', 'waiting'], ['stored', 'stored'], ['offline', 'offline']]} theme={theme} all={all} width="585" height="1266" style={{ borderRadius: unit * 0.044 }} />
      </div>
      <Flag part="phoneFlag" unit={unit} />
      <span data-face="strip" className="ss-device-strip" style={{ ...box([WORDS.width, WORDS.height], unit), fontSize: unit * 0.042 }}>
        {WORDS.text}
      </span>
    </>
  );
}
