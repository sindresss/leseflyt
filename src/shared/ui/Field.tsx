import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '../lib/cn';

export interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional = false,
  children,
  className,
}: FieldProps) {
  return (
    <div className={cn('ui-field', error && 'ui-field--error', className)}>
      <div className="ui-field__label-row">
        <label className="ui-field__label" htmlFor={htmlFor}>
          {label}
        </label>
        {optional ? <span className="ui-field__optional">Valgfritt</span> : null}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="ui-field__error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="ui-field__hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface LabeledControlProps {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  fieldClassName?: string;
}

export type TextFieldProps = LabeledControlProps & InputHTMLAttributes<HTMLInputElement>;

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, optional, fieldClassName, className, id: suppliedId, ...props },
  ref,
) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={error}
      optional={optional}
      className={fieldClassName}
    >
      <input
        ref={ref}
        id={id}
        className={cn('ui-input', className)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...props}
      />
    </Field>
  );
});

export type TextAreaProps = LabeledControlProps & TextareaHTMLAttributes<HTMLTextAreaElement>;

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hint, error, optional, fieldClassName, className, id: suppliedId, ...props },
  ref,
) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={error}
      optional={optional}
      className={fieldClassName}
    >
      <textarea
        ref={ref}
        id={id}
        className={cn('ui-input ui-textarea', className)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...props}
      />
    </Field>
  );
});

export type SelectFieldProps = LabeledControlProps & SelectHTMLAttributes<HTMLSelectElement>;

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, hint, error, optional, fieldClassName, className, id: suppliedId, children, ...props },
  ref,
) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={error}
      optional={optional}
      className={fieldClassName}
    >
      <select
        ref={ref}
        id={id}
        className={cn('ui-input ui-select', className)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...props}
      >
        {children}
      </select>
    </Field>
  );
});
