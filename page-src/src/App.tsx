// The page as an app shell filling the frame: the desks as tabs (in aoe's own header where it draws them),
// then the overview of them all, or a desk: its card list and the shown card side by side, each scrolling in its own
// box. On a wide frame a card opened from the overview shows there, beside what waits. In a narrow frame on a desktop
// the list sits above the card, and on a phone the two are views with a bar under the card (usePhone.ts). The page
// itself never scrolls.
import clsx from "clsx";
import { ArrowLeft, ChevronLeft, ChevronRight, SquareTerminal, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AskSaid } from "./components/AskDesk";
import { CardView } from "./components/Cards";
import { DeskOff } from "./components/DeskOff";
import { HomeView } from "./components/Home";
import { InstructionsView } from "./components/Instructions";
import { Shortcuts } from "./components/Keys";
import { ListColumn } from "./components/Split";
import { Manage } from "./components/Manage";
import { AllDesks, Overview } from "./components/Overview";
import { TabBar } from "./components/Tabs";
import { TextSheet } from "./components/TextSheet";
import { openSheet, type Question } from "./sheet";
import { Button, Msg, Note } from "./components/ui";
import { ImagesCtx, LinksCtx } from "./links";
import { ALL, arr, askedAbout, askedText, askOf, deskRow, deskTitle, HOME, inAll, MANAGE, placeIn, queueOf, refOf, selOf, THIS_CARD, titleOf, type Action } from "./model";
import type { DeskStore } from "./store";
import { warningsOf } from "./warnings";
import { WarningBanner } from "./components/Warnings";
import { useAsk } from "./useAsk";
import { useDesk, type Desk } from "./useDesk";
import { isPhone, usePhone } from "./usePhone";

/** Under the card on a phone, in reach of the thumb: back, the card's place among all that wait, a question about the
 *  card or anything else, the card's session, and the card before and after. Words, no icons, or 390px is too narrow. */
function CardBar({ d }: { d: Desk }) {
  const q = queueOf(d.s);
  const at = placeIn(q, d.s.desk, d.sel.key);
  const orch = d.s.payload?.orch?.session;
  const desk = useAsk(d, d.s.desk, "card");
  const it = d.sel.entry?.item;
  const session = it?.session && !it.sessionGone && d.s.pane.session !== it.session ? it.session : undefined;
  // a failed open is said over the bar, in full: beside the button it would crowd the bar
  const err = [session, orch].map((id) => id && d.s.msgs[`open:${id}`]).find(Boolean);
  const questions: Question[] = [];
  if (it && orch && !d.ro)
    questions.push({
      about: THIS_CARD,
      asks: `Ask the orchestrator about ${refOf(it)} ${titleOf(it)}. It answers under the card${it.card ? "; the card stays open" : ""}.`,
      done: "Send",
      value: askedText(d.s, it.key),
      box: { placeholder: "Your question" },
      sends: true,
      put: (text) => {
        if (text.trim()) void d.ask(it.key, askedAbout(d.full(it.key) || it), text.trim());
        return true;
      },
    });
  if (desk.question) questions.push(desk.question);
  const back = d.s.fromAll ? "Back to all desks" : "Back to the cards";
  const step = (by: 1 | -1, label: string, Icon: LucideIcon) => (
    <Button small onClick={() => d.dispatch({ type: "step", by })} disabled={!q[at + by]} aria-label={label}>
      <Icon size={15} aria-hidden />
    </Button>
  );
  const tight = "min-w-11 @max-[24rem]:px-2!";
  return (
    <div data-card-bar className="@container hidden flex-none border-t border-surface-700 pb-(--safe-bottom) phone:block">
      {err && (
        <p role="alert" className="m-0 px-3 pt-1.5 text-xs text-status-error-text">
          {err}
        </p>
      )}
      <div className="flex items-center gap-1 px-2 py-1.5 *:[button]:flex-none @min-[24rem]:gap-1.5">
        <Button small onClick={() => d.dispatch({ type: "back" })} aria-label={back} className={tight}>
          <ArrowLeft size={15} aria-hidden />
          <span className="hidden @min-[24rem]:inline">{d.s.fromAll ? "All" : "Cards"}</span>
        </Button>
        {/* with no room for all of it, the count wraps out of sight: the buttons keep their size */}
        <span className="flex h-4 min-w-0 flex-1 flex-wrap overflow-hidden font-mono text-xs whitespace-nowrap text-text-secondary tabular-nums before:h-4 before:content-['']">
          <span>{at >= 0 ? `${at + 1} of ${q.length}` : ""}</span>
        </span>
        {questions.length > 0 && (
          <Button small aria-label={`Ask the ${desk.name}`} onClick={() => openSheet(...questions)} className={tight}>
            Ask
          </Button>
        )}
        {!desk.asks && desk.act && (
          <Button small aria-label="Open orchestrator" title="Open orchestrator" onClick={desk.act}>
            <SquareTerminal size={15} aria-hidden />
          </Button>
        )}
        {session && (
          // a phone has no room for tabs: it opens in place of the page
          <Button small aria-label="Open session" onClick={() => d.openSession(session)} className={tight}>
            Session
          </Button>
        )}
        {at >= 0 && step(-1, "Previous card", ChevronLeft)}
        {at >= 0 && step(1, "Next card", ChevronRight)}
      </div>
    </div>
  );
}

function Detail({ d, className }: { d: Desk; className?: string }) {
  const e = d.sel.entry;
  if (d.s.payload && d.sel.key === HOME)
    return <HomeView d={d} />;
  let body;
  if (!d.s.payload) body = <Note className="p-5">Loading…</Note>;
  else if (e) body = <CardView key={`${d.s.desk}:${e.key}`} d={d} s={e.item} />;
  else
    body = (
      <div className="grid flex-1 place-items-center p-6">
        <Note>Nothing needs you.</Note>
      </div>
    );
  return (
    <main
      aria-label="Card"
      className={clsx(
        "card-shadow flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-surface-700 bg-surface-900",
        className,
      )}
    >
      {body}
      <CardBar d={d} />
    </main>
  );
}

const PHONE_SHEET = "phone:rounded-t-[28px] phone:rounded-b-none phone:border-x-0 phone:border-b-0";

export default function App({ store }: { store: DeskStore }) {
  const d = useDesk(store);
  const { s } = d;
  const p = s.payload;
  const dispatch = useRef(d.dispatch);
  const gAt = useRef(0);
  const [shortcuts, setShortcuts] = useState(false);
  const closeShortcuts = useCallback(() => setShortcuts(false), []);
  // keyboard moves put focus on the selected row (or the card) and announce it; mouse and auto-advance do not
  const statusRef = useRef<HTMLParagraphElement>(null);
  const focusSelected = useCallback(() => {
    const st = store.get();
    const sel = selOf(st);
    const phone = isPhone();
    let target: HTMLElement | null = null;
    if (inAll(st)) {
      const key = `${st.desk}:${sel.key}`;
      target = [...document.querySelectorAll<HTMLElement>('nav[aria-label="What waits"] [data-key]')].find((el) => el.dataset.key === key) ?? null;
    } else if (!st.layout.collapsed && !(phone && st.view === "card")) {
      target = [...document.querySelectorAll<HTMLElement>('nav[aria-label="Cards"] [data-key]')].find((el) => el.dataset.key === sel.key) ?? null;
    }
    // a list folded to its line (beside a session) keeps the focus that line was given
    if (!target && !document.activeElement?.closest?.("[data-list-line]"))
      target = document.querySelector<HTMLElement>('main[aria-label="Card"] article h3');
    target?.focus({ preventScroll: true });
    const it = sel.entry?.item;
    if (statusRef.current) statusRef.current.textContent = it ? `Selected card: ${refOf(it)} ${titleOf(it)}` : "";
  }, [store]);
  // arrows, j/k, g g and G, and Cmd/Ctrl+arrows move through the cards; `?` lists the shortcuts; Esc goes back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t?.matches?.("textarea,input,select,[contenteditable]");
      const inDialog = !!t?.closest?.('[role="dialog"]');
      const modal = () => !!document.querySelector("[data-sheet],[data-media-full],[data-shortcuts]");
      const send = (a: Action) => {
        const before = store.get();
        flushSync(() => dispatch.current(a));
        if (store.get() !== before) focusSelected();
      };
      const go = (to: "prev" | "next" | "first" | "last") => send({ type: "go", to });
      // Ctrl/Cmd+Enter, from the reply box or anywhere on the card, presses the filled button:
      // whatever the card recommends, never a fixed Approve; in a question about the card it sends the question
      if (
        e.key === "Enter" &&
        !t?.closest?.("[data-ask-about]") &&
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        store.get().page !== "instructions"
      ) {
        const b = document.querySelector<HTMLButtonElement>(
          'main [data-primary="true"]',
        );
        if (b && !b.disabled && b.getAttribute("aria-disabled") !== "true") {
          e.preventDefault();
          // a held key still comes here once its question is sent and the box is gone
          if (!e.repeat) b.click();
        }
        return;
      }
      // ? opens the keyboard shortcuts, outside fields and other dialogs
      if (e.key === "?" && !typing && !inDialog && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.repeat || modal()) return;
        e.preventDefault();
        setShortcuts(true);
        return;
      }
      // 1 to 9 ask a desk's orchestrator from All, in the order it lists the desks; also from its tab, just clicked
      if (/^[1-9]$/.test(e.key) && (store.get().desk === ALL || inAll(store.get()))) {
        if (isPhone() || inDialog || modal() || e.repeat || typing || e.metaKey || e.ctrlKey || e.altKey) return;
        const id = arr(store.get().desks?.rows)[+e.key - 1]?.id;
        if (!id) return;
        const { asks, orch } = askOf(store.get(), id);
        if (!asks && !orch) return;
        e.preventDefault();
        if (asks) dispatch.current({ type: "asking", at: { desk: id, at: "list" } });
        else store.openSession(orch!);
        return;
      }
      if (typing || inDialog || modal() || t?.matches?.("[role=separator],[role=tab]") || e.altKey) return;
      // Instructions: Esc goes back to the desk's cards
      if (store.get().page === "instructions") {
        if (e.key === "Escape") {
          e.preventDefault();
          send({ type: "page", page: "desk" });
        }
        return;
      }
      // Cmd/Ctrl + Up/Down: the first or last card, as a desktop list
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        go(e.key === "ArrowUp" ? "first" : "last");
        return;
      }
      if (e.metaKey || e.ctrlKey) return;
      // [ hides or shows the card list on a desktop
      if (e.key === "[") {
        if (isPhone() || !store.get().payload || inAll(store.get())) return;
        e.preventDefault();
        if (e.repeat) return;
        const hide = !store.get().layout.collapsed;
        store.setLayout({ collapsed: hide });
        requestAnimationFrame(() => document.querySelector<HTMLElement>(hide ? "[data-list-show]" : "[data-list-hide]")?.focus({ preventScroll: true }));
        return;
      }
      if (e.key === "Escape") {
        const st = store.get();
        if (inAll(st) || (isPhone() && st.page === "desk" && st.view === "card")) {
          e.preventDefault();
          send({ type: "back" });
        }
        return;
      }
      // vim: gg first, G last, j/k next and previous along with the arrows
      if (e.key === "g" && !e.shiftKey) {
        e.preventDefault();
        if (e.repeat) return;
        const now = Date.now();
        if (now - gAt.current < 800) {
          gAt.current = 0;
          go("first");
        } else gAt.current = now;
        return;
      }
      if (e.key === "G" && e.shiftKey) {
        e.preventDefault();
        gAt.current = 0;
        go("last");
        return;
      }
      const to =
        e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "k"
          ? "prev"
          : e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "j"
            ? "next"
            : null;
      gAt.current = 0;
      if (!to) return;
      e.preventDefault();
      go(to);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [store, focusSelected]);

  // a desk that is off says so and can be turned on; what needs the maintainer is the banner under the
  // tabs, and what passes by itself a badge beside the status (components/Warnings.tsx)
  const { desk, view, page } = s;
  const all = inAll(s);
  const warnings = s.off || desk === MANAGE ? [] : warningsOf(d).filter((w) => !w.badge);
  // a phone has no home: its card list is the home
  const phone = usePhone();
  const noCard = phone && !!p && view === "card" && d.sel.key === HOME;
  useEffect(() => {
    if (noCard) d.dispatch({ type: "view", view: "list" });
  }, [noCard, d]);
  const retryMsg = s.msgs.retry || p?.ctx?.msgs?.retry;
  const title = desk === ALL || all ? "All desks" : desk === MANAGE ? "Manage desks" : p ? deskTitle(p) : s.off?.title || deskRow(s)?.title || "Desk";
  const card = view === "card";
  const banner = <WarningBanner warnings={warnings} footer={retryMsg ? <Msg>{retryMsg}</Msg> : null} />;
  return (
    <LinksCtx value={s.ctx.webLinks ? "browser" : s.links ? store.openUrl : null}>
      <ImagesCtx value={!!s.ctx.webImages}>
      <div className="flex h-full flex-col overflow-hidden bg-page text-sm text-text-primary">
        <h1 className="sr-only">{title}</h1>
        {/* the page moved on by itself: said, since focus does not follow */}
        <p role="status" className="sr-only">
          {s.armed && s.armed.key === d.sel.entry?.key ? `Next card: ${titleOf(d.sel.entry.item)}` : ""}
        </p>
        <p ref={statusRef} data-said role="status" className="sr-only" />
        {s.ctx.headerTabs ? <div className="h-2 flex-none" /> : <TabBar d={d} />}
        {!all && banner}
        {!all && <AskSaid d={d} desk={desk} className="flex-none px-4 pb-1.5" />}
        <div id="desk" className="flex min-h-0 flex-1 gap-2 px-2 pb-[max(0.5rem,var(--safe-bottom))] stack:flex-col phone:px-0 phone:pb-0">
          {!desk ? (
            <Note className="p-3">Loading…</Note>
          ) : all || (desk === ALL && s.wide) ? (
            <AllDesks d={d}>
              {all && (
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {/* the card's desk's own */}
                  <div className="-mx-2 flex-none">{banner}</div>
                  <Detail d={d} />
                </div>
              )}
            </AllDesks>
          ) : desk === ALL ? (
            <Overview d={d} />
          ) : desk === MANAGE ? (
            <Manage d={d} className={PHONE_SHEET} />
          ) : s.off ? (
            <DeskOff d={d} className={PHONE_SHEET} />
          ) : page === "instructions" ? (
            <InstructionsView d={d} className={PHONE_SHEET} />
          ) : (
            <>
              <ListColumn d={d} cardOpen={card} />
              {/* a box not on the screen can't be scrolled to where it was left */}
              {(card || !phone) && <Detail d={d} className={PHONE_SHEET} />}
            </>
          )}
        </div>
      </div>
      <TextSheet />
      {shortcuts && <Shortcuts onClose={closeShortcuts} />}
    </ImagesCtx>
    </LinksCtx>
  );
}
