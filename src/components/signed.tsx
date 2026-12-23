/** A difference with its sign in front, also where the text runs from right to left. */
export const Signed = ({ of, children }: { of: number; children: string }) => (
  <bdi dir="ltr">
    {of > 0 ? "+" : "−"}
    {children}
  </bdi>
);
