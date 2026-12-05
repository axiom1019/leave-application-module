/*
 * The page's "+ Add …" button ("Register a person", "Add holiday", …), as in the GAS app: a blue
 * button with a plus and the words. Put it in the page header (AppShell's actions).
 */
import { Plus } from 'lucide-react';

interface AddButtonProps {
  /** What the button adds, e.g. "Add holiday". */
  label: string;
  onClick: () => void;
}

export function AddButton({ label, onClick }: AddButtonProps) {
  return (
    <button type="button" className="btn primary" onClick={onClick}>
      <Plus size={16} aria-hidden="true" />
      {label}
    </button>
  );
}
