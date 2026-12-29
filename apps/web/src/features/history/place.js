// Where someone was reading when they opened an earlier version, to bring them back there.
let place = 0;

export function rememberPlace() {
  place = window.scrollY;
}

export function returnToPlace() {
  window.scrollTo(0, place);
}
