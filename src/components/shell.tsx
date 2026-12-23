"use client";
import { Menu, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { type ReactNode, useEffect, useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { Kit, LoadoutButton } from "@/kit";
import { siteConfig } from "@/lib/site";

const pages = [
  { href: "/calculator/", title: "Calculator" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

function Links() {
  const here = usePathname().replace(/\/?$/, "/");
  return pages.map(({ href, title }) => (
    <Link key={href} href={href} aria-current={here === href ? "page" : undefined}>
      {title}
    </Link>
  ));
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button type="button" className="icon-button" aria-label="Change theme" title="Change theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <Sun size={20} aria-hidden="true" className="only-dark" />
      <Moon size={20} aria-hidden="true" className="only-light" />
    </button>
  );
}

/** The pages on a small screen. */
function PageMenu() {
  const menu = useRef<HTMLElement>(null);
  const here = usePathname();
  useEffect(() => {
    const sheet = menu.current;
    if (sheet?.matches(":popover-open")) sheet.hidePopover();
  }, [here]);
  return (
    <>
      <button type="button" className="icon-button page-menu-button" aria-label="Menu" title="Menu" popoverTarget="page-menu">
        <Menu size={22} aria-hidden="true" />
      </button>
      <nav ref={menu} id="page-menu" popover="auto" className="page-menu" aria-label="Pages">
        <Links />
        <DesignSwitch here="new" row className="page-menu-design" />
      </nav>
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      <a href="#content" className="skip">
        Skip to the content
      </a>
      <header className="top">
        <Link href="/" className="brand" translate="no">
          {/* Not /icon.svg: the classic design has another picture under that name, and browsers keep it. */}
          <img src="/kit/icons/loanlens.svg" alt="" width={34} height={34} />
          {siteConfig.name}
        </Link>
        <nav className="top-pages" aria-label="Main">
          <Links />
        </nav>
        <div className="top-tools">
          <DesignSwitch here="new" />
          <LanguageMenu />
          <ThemeButton />
          <PageMenu />
          <LoadoutButton />
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <footer className="bottom">
        <p>Your figures stay on your device</p>
        <nav aria-label="More">
          <Link href="/privacy/">Privacy</Link>
          <Link href="/faq/">FAQ</Link>
          <a href={siteConfig.source} target="_blank" rel="noreferrer">
            View source
          </a>
          <a href="https://deadlymind.com/en/loadout" target="_blank" rel="noreferrer" translate="no">
            Loadout
          </a>
        </nav>
      </footer>
      <Kit app="loanlens" pages={[{ href: "/", title: "Home" }, ...pages]} />
    </ThemeProvider>
  );
}
