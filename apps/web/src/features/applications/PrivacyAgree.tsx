/*
 * The privacy notice (opens on click) and the "I have read it" tick box, as at the end of the GAS
 * app's File leave window. Filing needs the tick.
 */
interface Props {
  privacy: { text: string; approved: boolean } | undefined;
  agree: boolean;
  onAgree: (agree: boolean) => void;
  error?: string;
}

export function PrivacyAgree({ privacy, agree, onAgree, error }: Props) {
  return (
    <div>
      <details className="mt-2">
        <summary className="cursor-pointer text-[0.8125rem] font-bold">
          Privacy notice{privacy?.approved === false ? ' (draft, awaiting DPO approval)' : ''}
        </summary>
        <div className="mt-2 text-[0.8125rem] whitespace-pre-line text-ink-2">{privacy?.text}</div>
      </details>
      <label className="choice mt-2">
        <input type="checkbox" checked={agree} onChange={(e) => onAgree(e.target.checked)} />
        <span>I have read the privacy notice, and the details above are true.</span>
      </label>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
