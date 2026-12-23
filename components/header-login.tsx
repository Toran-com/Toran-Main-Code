"use client";

import { Icon } from "@/components/icon";
import Link from "next/link";
import { useSyncExternalStore } from "react";

// "Log in" in the header, outlined: nobody needs it to find an event, so
// the page's own saffron button comes first. It opens the way in
// for families and for mandir committees (/login). Once logged in it's a
// person in a circle, for "Your account". The login session's cookie
// (sb-…-auth-token) says which; until the page has loaded in the browser
// it's "Log in". On the narrowest phones "Log in" is the person too, so
// the header still fits.
const noSubscribe = () => () => {};
const loggedIn = () => /(^|;\s*)sb-[^=]+-auth-token/.test(document.cookie);

const PERSON = <Icon name="user" className="size-[22px]" />;

export function HeaderLogin({
  logIn,
  account,
}: {
  logIn: string;
  account: string;
}) {
  const known = useSyncExternalStore(noSubscribe, loggedIn, () => false);
  if (known)
    return (
      <Link
        href="/account"
        aria-label={account}
        title={account}
        className="border-line-strong text-ink hover:bg-sunk inline-flex h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-[8px] rounded-full border-2 px-[10px] text-[18px] font-semibold no-underline transition-colors"
      >
        {PERSON}
        <span className="hidden whitespace-nowrap xl:inline">{account}</span>
      </Link>
    );
  return (
    <Link
      href="/login"
      title={logIn}
      className="border-line-strong text-ink hover:bg-sunk inline-flex h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-[6px] rounded-full border-2 px-[14px] text-[18px] font-semibold whitespace-nowrap no-underline transition active:scale-[0.97] max-[359px]:px-[9px]"
    >
      <span className="hidden max-[359px]:inline-flex">{PERSON}</span>
      <span className="max-[359px]:sr-only">{logIn}</span>
    </Link>
  );
}
