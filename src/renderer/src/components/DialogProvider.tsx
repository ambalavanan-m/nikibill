import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

export type DialogVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertOptions {
  title?: string;
  variant?: DialogVariant;
  okText?: string;
}

export interface ConfirmOptions {
  title?: string;
  variant?: DialogVariant;
  confirmText?: string;
  cancelText?: string;
}

export interface PromptOptions {
  title?: string;
  variant?: DialogVariant;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
}

interface DialogContextValue {
  alert: (message: string, options?: AlertOptions) => Promise<void>;
  confirm: (message: string, options?: ConfirmOptions) => Promise<boolean>;
  prompt: (message: string, options?: PromptOptions) => Promise<string | null>;
}

type ActiveRequest =
  | {
      kind: 'alert';
      message: string;
      options: AlertOptions;
      resolve: () => void;
    }
  | {
      kind: 'confirm';
      message: string;
      options: ConfirmOptions;
      resolve: (val: boolean) => void;
    }
  | {
      kind: 'prompt';
      message: string;
      options: PromptOptions;
      resolve: (val: string | null) => void;
    };

const DialogContext = createContext<DialogContextValue | null>(null);

let globalDialogBridge: DialogContextValue | null = null;

export function appAlert(message: string, options?: AlertOptions): Promise<void> {
  if (globalDialogBridge) return globalDialogBridge.alert(message, options);
  return Promise.resolve();
}

export function appConfirm(message: string, options?: ConfirmOptions): Promise<boolean> {
  if (globalDialogBridge) return globalDialogBridge.confirm(message, options);
  return Promise.resolve(false);
}

export function appPrompt(message: string, options?: PromptOptions): Promise<string | null> {
  if (globalDialogBridge) return globalDialogBridge.prompt(message, options);
  return Promise.resolve(null);
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used inside <DialogProvider>');
  }
  return ctx;
}

function inferVariant(message: string, explicit?: DialogVariant): DialogVariant {
  if (explicit) return explicit;
  const lower = message.toLowerCase();
  if (lower.includes('error') || lower.includes('failed') || lower.includes('invalid') || lower.includes('incorrect') || lower.includes('cannot')) {
    return 'danger';
  }
  if (lower.includes('saved') || lower.includes('exported') || lower.includes('imported') || lower.includes('updated') || lower.includes('created') || lower.includes('copied') || lower.includes('backed up') || lower.includes('success')) {
    return 'success';
  }
  if (lower.includes('delete') || lower.includes('remove') || lower.includes('warning') || lower.includes('no ')) {
    return 'warning';
  }
  return 'info';
}

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queueRef = useRef<ActiveRequest[]>([]);
  const [current, setCurrent] = useState<ActiveRequest | null>(null);
  const [promptVal, setPromptVal] = useState('');

  const showNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    if (next?.kind === 'prompt') {
      setPromptVal(next.options.defaultValue ?? '');
    }
    setCurrent(next);
  }, []);

  const enqueue = useCallback(
    (req: ActiveRequest) => {
      setCurrent((prev) => {
        if (!prev) {
          if (req.kind === 'prompt') {
            setPromptVal(req.options.defaultValue ?? '');
          }
          return req;
        }
        queueRef.current.push(req);
        return prev;
      });
    },
    []
  );

  const alertFn = useCallback(
    (message: string, options: AlertOptions = {}) =>
      new Promise<void>((resolve) => {
        enqueue({ kind: 'alert', message, options, resolve });
      }),
    [enqueue]
  );

  const confirmFn = useCallback(
    (message: string, options: ConfirmOptions = {}) =>
      new Promise<boolean>((resolve) => {
        enqueue({ kind: 'confirm', message, options, resolve });
      }),
    [enqueue]
  );

  const promptFn = useCallback(
    (message: string, options: PromptOptions = {}) =>
      new Promise<string | null>((resolve) => {
        enqueue({ kind: 'prompt', message, options, resolve });
      }),
    [enqueue]
  );

  const value = React.useMemo<DialogContextValue>(
    () => ({ alert: alertFn, confirm: confirmFn, prompt: promptFn }),
    [alertFn, confirmFn, promptFn]
  );

  useEffect(() => {
    globalDialogBridge = value;
    return () => {
      if (globalDialogBridge === value) {
        globalDialogBridge = null;
      }
    };
  }, [value]);

  const handleClose = (accepted: boolean) => {
    if (!current) return;
    const req = current;
    showNext();
    if (req.kind === 'alert') {
      req.resolve();
    } else if (req.kind === 'confirm') {
      req.resolve(accepted);
    } else {
      req.resolve(accepted ? promptVal : null);
    }
  };

  const variant: DialogVariant = current
    ? inferVariant(current.message, current.options.variant)
    : 'info';

  const defaultTitle =
    variant === 'danger'
      ? 'Action Required'
      : variant === 'warning'
        ? 'Confirmation & Permission'
        : variant === 'success'
          ? 'Success'
          : 'NikiBill';

  const title = current?.options.title || defaultTitle;

  const IconComp =
    variant === 'danger'
      ? ShieldAlert
      : variant === 'warning'
        ? AlertTriangle
        : variant === 'success'
          ? CheckCircle2
          : Info;

  const iconColor =
    variant === 'danger'
      ? '#dc2626'
      : variant === 'warning'
        ? '#d97706'
        : variant === 'success'
          ? '#16a34a'
          : '#2563eb';

  return (
    <DialogContext.Provider value={value}>
      {children}
      <ModalDialog
        open={Boolean(current)}
        onClose={() => handleClose(false)}
        title={title}
        footer={
          current?.kind === 'alert' ? (
            <button
              type="button"
              className="btn btn-primary"
              autoFocus
              onClick={() => handleClose(true)}
            >
              {current.options.okText || 'OK'}
            </button>
          ) : current ? (
            <>
              <button type="button" className="btn" onClick={() => handleClose(false)}>
                {current.options.cancelText || 'Cancel'}
              </button>
              <button
                type="button"
                className={`btn ${variant === 'danger' ? 'btn-danger' : 'btn-primary'}`}
                autoFocus={current.kind === 'confirm'}
                onClick={() => handleClose(true)}
              >
                {current.options.confirmText || 'Confirm'}
              </button>
            </>
          ) : null
        }
      >
        {current ? (
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                background: `${iconColor}18`,
                color: iconColor
              }}
            >
              <IconComp size={20} />
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, whiteSpace: 'pre-line', lineHeight: 1.5 }}>{current.message}</p>
              {current.kind === 'prompt' ? (
                <input
                  type="text"
                  className="input"
                  style={{ marginTop: 12 }}
                  autoFocus
                  placeholder={current.options.placeholder}
                  value={promptVal}
                  onChange={(e) => setPromptVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleClose(true);
                    }
                  }}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </DialogContext.Provider>
  );
};
