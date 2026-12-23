import type { Metadata } from "next";
import { ClearWork } from "@/components/clear-work";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy",
  description: "LoanLens works out your loan on your own device. What is kept there, how to remove it, and what a shared link contains.",
  alternates: { canonical: "/privacy/" },
};

export default function PrivacyPage() {
  return (
    <div className="reading">
      <h1>Your figures stay with you</h1>
      <p className="lead">LoanLens has no account and no database. Every payment, chart and file is worked out in your browser, and nothing you type is sent anywhere.</p>

      <h2>What is kept on this device</h2>
      <p>The loans on your desk, the ones you saved under a name, the currency and the way numbers are written, so that everything is still there next time. Your language and light or dark are remembered as well.</p>
      <p>LoanLens has two designs, and each keeps its own loans. This one copies what you have in the classic design and leaves the original there as it is.</p>
      <ClearWork />

      <h2>Links you share</h2>
      <p>A link carries the names and figures of the loans in it, and whoever has the link can read them. They stand behind the # of the address, a part that browsers never send to a server. Links made in the classic design carry them in front of it, so with those the server that delivers this page can see them. Once a link is open, the figures disappear from the address bar.</p>

      <h2>What the server sees</h2>
      <p>This site is a folder of plain files. As with every website, the server that delivers them may note the time, the address of the page, the kind of browser and the IP address, to keep the service safe. There are no cookies for tracking, no advertising and no analytics.</p>
      <DesignNote />

      <h2>Sending a file to another app</h2>
      <p>If you choose “Send to…”, your file goes from one browser tab to the next, on your device.</p>

      <p>
        <small>Last changed in December 2026</small>
      </p>
    </div>
  );
}
