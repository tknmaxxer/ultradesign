import React, { useState } from 'react';

export type TaskActionProps = {
  state?: 'normal' | 'disabled' | 'loading' | 'empty' | 'error';
  /** Passed to the root so page checks can find this item when role and name are not enough. */
  'data-testid'?: string;
};

/** A complete local selection action; production callers supply their task state. */
export function TaskAction({ state = 'normal', 'data-testid': testId }: TaskActionProps) {
  const [saved, setSaved] = useState(false);
  const [hovered, setHovered] = useState(false);
  const blocked = state === 'disabled' || state === 'loading' || state === 'empty';
  return (
    <section className="zd-action" aria-label="Selection action" data-testid={testId}>
      <p>{state === 'empty' ? 'Select an item to save.' : 'Keep this selection for your next visit.'}</p>
      {state === 'error' && !saved && <p role="alert">The selection was not saved. Try again.</p>}
      <button
        className="zd-button"
        type="button"
        disabled={blocked}
        aria-busy={state === 'loading'}
        data-hovered={hovered}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onClick={() => setSaved(true)}
      >
        {state === 'loading' ? 'Saving selection' : state === 'error' ? 'Try saving again' : 'Save selection'}
      </button>
      <p role="status">{saved ? 'Selection saved locally.' : state === 'loading' ? 'Saving your selection.' : ''}</p>
    </section>
  );
}
