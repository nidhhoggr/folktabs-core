//Tooltips on a touch screen.
//
//A touch screen cannot hover. The browser still sends a hover with a tap, which shows a tooltip that stays until
//something else is tapped, so on one the tooltips are not shown by hovering (see ABCPlayer.tooltipify): the icons
//show theirs when they are held, and the compatibility button shows its notes when it is tapped.

//A tap on an icon does what the icon does, so its tooltip is shown by holding it instead, and the tap that ends the
//hold does nothing.
const HOLD_MS = 450; //how long an icon is held to show what it is
const SHOWN_MS = 2500; //how long it is shown
const MOVED_PX = 10; //a finger that moves further is scrolling, not holding

export const isCoarsePointer = () => typeof window !== "undefined"
  && !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

export const isTouchScreen = (player) => !!player.options?.isMobileBuild || isCoarsePointer();

export function tooltipsOnHold(player, {selector}) {
  if (!isTouchScreen(player)) return;
  const icons = Array.from(document.querySelectorAll(selector));
  if (!icons.length) return;
  const container = icons[0].parentElement;
  let timer;
  let hideTimer;
  let startAt;
  let held = false; //a hold showed a tooltip, so the tap that ends it is not a click on the icon
  let current;

  const hide = () => {
    clearTimeout(hideTimer);
    current?.hide();
    current = null;
  };

  const show = (icon) => {
    hide();
    //made when it is first held, and from what the icon says then (the player keeps it up to date)
    const instance = icon._holdTooltip || (icon._holdTooltip = player.ioc.tippy(icon, {
      trigger: "manual",
      placement: "bottom",
      onShow(tip) {
        const text = icon.dataset.tooltip;
        if (!text) return false;
        tip.setContent(text);
        return true;
      },
    }));
    instance.show();
    current = instance;
    hideTimer = setTimeout(hide, SHOWN_MS);
  };

  container.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    const icon = e.target.closest("[data-tooltip]");
    if (!icon || !container.contains(icon)) return;
    held = false;
    startAt = {x: e.clientX, y: e.clientY};
    clearTimeout(timer);
    timer = setTimeout(() => {
      held = true;
      show(icon);
    }, HOLD_MS);
  });
  const cancel = () => clearTimeout(timer);
  container.addEventListener("pointerup", cancel);
  container.addEventListener("pointercancel", cancel);
  container.addEventListener("pointermove", (e) => {
    if (startAt && Math.hypot(e.clientX - startAt.x, e.clientY - startAt.y) > MOVED_PX) cancel();
  });
  //the click that ends a hold is not a use of the icon (this comes before the icon's own handler)
  container.addEventListener("click", (e) => {
    if (!held) return;
    held = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
  //holding would otherwise open the menu of the browser
  container.addEventListener("contextmenu", (e) => e.preventDefault());
  //a tap anywhere else puts it away
  document.addEventListener("pointerdown", (e) => {
    if (current && !container.contains(e.target)) hide();
  });
}

//The compatibility button says which notes of the tune the instrument can play, in its tooltip. On a touch screen it
//shows the same notes when it is tapped, and hides them when something else is.
const LABELS = [
  ["compatible", "Playable"],
  ["unplayable", "Unplayable"],
  ["incompatible", "Incompatible"],
];

//What the button says, as a list of lines: the notes of the song in each group that has any
function describe(player) {
  const notes = player.currentSong?.compatibility?.compatibleNotes;
  if (!notes) return [];
  return LABELS.filter(([key]) => notes[key]?.length).map(([key, label]) => [label, notes[key].join(" ")]);
}

export function compatibilityOnTap(player) {
  const button = player.domBinding?.compatibility;
  if (!button || !isTouchScreen(player)) return;
  player.ioc.tippy(button, {
    trigger: "click",
    hideOnClick: true,
    placement: "bottom",
    maxWidth: 280,
    onShow(instance) {
      const lines = describe(player);
      const content = document.createElement("div");
      if (!lines.length) content.textContent = "No notes to tell about yet.";
      lines.forEach(([label, notes]) => {
        const row = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = `${label}: `;
        row.append(name, notes);
        content.append(row);
      });
      instance.setContent(content);
    },
  });
}
