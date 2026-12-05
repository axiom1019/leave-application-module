/*
 * The app's button, in the GAS app's style. Use variant="primary" for the main action on a page,
 * "secondary" for the rest, and "danger" for actions like Cancel application. Every button in the
 * app should be this one so they all look and behave the same.
 */
import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger';

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'btn primary',
  secondary: 'btn',
  danger: 'btn danger',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`${VARIANT_CLASSES[variant]} ${className}`.trim()} {...rest} />;
}
