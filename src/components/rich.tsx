import { Fragment, type ReactNode } from "react";

/** A comma after a button could begin the next line. An invisible joiner keeps it with the button. */
const held = (piece: string, index: number) => (index ? piece.replace(/^(?=[\u00a0\u202f]?[\p{Pe}\p{Pf}\p{Po}])/u, "\u2060") : piece);

/** Puts elements into a translated sentence: "Done in {end}" keeps its place for {end} in every language. */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return text.split(/(\{\w+\})/).map((piece, index) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1];
    return <Fragment key={index}>{name && name in parts ? parts[name] : held(piece, index)}</Fragment>;
  });
}
