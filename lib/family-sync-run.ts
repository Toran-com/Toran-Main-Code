// The work behind components/family-sync.tsx (decision 0020), downloaded
// only when family accounts are on and someone is logged in: fetch what the
// account holds, put it together with this phone's (lib/family-accounts.ts
// says how), then save every change here to the account. start() returns
// a function that stops it. An account that hasn't agreed to Toran keeping
// its lists has nothing saved and nothing read: start() just says so
// (lib/family-state.ts), and My Toran asks; agree() is the yes.
import {
  agreeToFamilySaving,
  loadFamilySaved,
  saveFamilySaved,
} from "@/app/(public)/(directory)/my/actions";
import {
  cleanSaved,
  combineSaved,
  type FamilySaved,
  keepChangesSince,
} from "@/lib/family-accounts";
import {
  clearFollowing,
  followingSnapshot,
  mergeFollowing,
  onFollowingChange,
  parseFollowing,
} from "@/lib/follow";
import { AGREED, setFamilyState, SYNCED } from "@/lib/family-state";
import {
  clearPlan,
  mergePlan,
  onPlanChange,
  parsePlan,
  planSnapshot,
} from "@/lib/plan";

const device = () => ({
  following: parseFollowing(followingSnapshot()),
  plan: parsePlan(planSnapshot()),
});

// Saves to the account, never failing loudly: a phone that loses its
// signal (or is put away) mid-save tries again once it's back online, or
// a few seconds later if it already is (up to a few times). Whatever's on
// the phone stays as it is either way.
const RETRY_MS = 3000;
const RETRIES = 3;
let retrying = false;
let tries = 0;

// The lists as they were when this phone was last in step with the account,
// kept on the phone while something here hasn't reached it (no signal). The
// next time the account answers, on this page or another day, what's been
// changed since is added to it rather than lost.
const UNSAVED = "toran:account-unsaved";
let inStep: FamilySaved | null = null;

function rememberUnsaved(before: FamilySaved | null) {
  try {
    if (before && !localStorage.getItem(UNSAVED)) {
      localStorage.setItem(UNSAVED, JSON.stringify(before));
    }
  } catch {
    // Storage blocked: it's tried again while the page is open.
  }
}
function readUnsaved(): FamilySaved | null {
  try {
    const kept = localStorage.getItem(UNSAVED);
    return kept ? cleanSaved(JSON.parse(kept)) : null;
  } catch {
    return null;
  }
}
function forgetUnsaved() {
  try {
    localStorage.removeItem(UNSAVED);
  } catch {
    // Nothing was kept.
  }
}

function saveQuietly(value: ReturnType<typeof device>) {
  const failed = () => {
    rememberUnsaved(inStep);
    retryLater();
  };
  void saveFamilySaved(value)
    .then((ok) => {
      if (!ok) return failed();
      tries = 0;
      inStep = value;
      forgetUnsaved();
    })
    .catch(failed);
}

function retryLater() {
  if (retrying) return;
  const again = () => {
    retrying = false;
    saveQuietly(device());
  };
  if (!navigator.onLine) {
    retrying = true;
    window.addEventListener("online", again, { once: true });
  } else if (tries < RETRIES) {
    retrying = true;
    tries++;
    setTimeout(again, RETRY_MS);
  }
}

export function start(): () => void {
  let stop = () => {};
  let cancelled = false;
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // No signal: leave the phone as it is, and try again once it's back
  // online (or a few seconds later, a few times).
  let loads = 0;
  let unwait = () => {};
  const loadAgain = () => {
    if (cancelled) return;
    if (!navigator.onLine) {
      const back = () => begin();
      window.addEventListener("online", back, { once: true });
      unwait = () => window.removeEventListener("online", back);
    } else if (loads < RETRIES) {
      loads++;
      const wait = setTimeout(begin, RETRY_MS);
      unwait = () => clearTimeout(wait);
    }
  };
  // What the phone held when the page opened (or when it was last in step
  // with the account), so a change made while the account was loading, or
  // out of signal, isn't lost to it.
  const before = readUnsaved() ?? device();
  const begin = () => {
    void loadFamilySaved().then(apply, () => {
      rememberUnsaved(before);
      loadAgain();
    });
  };
  const apply = (loaded: Awaited<ReturnType<typeof loadFamilySaved>>) => {
    if (cancelled || !loaded) return;
    if (!loaded.saved) {
      // Not agreed (or agreed and later deleted it): keep nothing, and
      // leave what's on this phone as it is.
      try {
        localStorage.removeItem(SYNCED);
      } catch {
        // Nothing to forget.
      }
      forgetUnsaved();
      setFamilyState("ask");
      return;
    }
    let synced: string | null = null;
    try {
      synced = localStorage.getItem(SYNCED);
    } catch {
      // Storage blocked: treat as the first time, which loses nothing.
    }
    const here = device();
    const first = synced !== loaded.userId;
    const combined = combineSaved(here, loaded.saved, first);
    // The first time, the phone's lists are all kept anyway.
    const next = first ? combined : keepChangesSince(before, here, combined);
    if (JSON.stringify(next) !== JSON.stringify(here)) {
      applying = true;
      clearFollowing();
      mergeFollowing(next.following);
      clearPlan();
      mergePlan(next.plan);
      applying = false;
    }
    try {
      localStorage.setItem(SYNCED, loaded.userId);
    } catch {
      // Fine: next time counts as a first time again.
    }
    inStep = combineSaved(here, loaded.saved, false);
    saveQuietly(next);
    setFamilyState("on");
    // From now on, each change here goes to the account.
    const save = () => {
      if (applying) return;
      clearTimeout(timer);
      timer = setTimeout(() => saveQuietly(device()), 600);
    };
    const offFollow = onFollowingChange(save);
    const offPlan = onPlanChange(save);
    stop = () => {
      offFollow();
      offPlan();
      clearTimeout(timer);
    };
  };
  begin();
  return () => {
    cancelled = true;
    unwait();
    stop();
  };
}

// The family ticked the box: put this phone's lists on the account, then
// tell components/family-sync.tsx to start keeping them in step.
export async function agree(): Promise<boolean> {
  const ok = await agreeToFamilySaving(true, device()).catch(() => false);
  if (ok) window.dispatchEvent(new Event(AGREED));
  return ok;
}
