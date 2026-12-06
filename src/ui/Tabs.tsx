import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export type TabItem<Value extends string> = {
  value: Value;
  label: string;
  content: ReactNode;
};

/**
 * Peer views of one section, one shown at a time. Every view stays in the
 * page, so what was entered in a view is kept while another one is shown.
 */
export function Tabs<Value extends string>({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: Value;
  items: ReadonlyArray<TabItem<Value>>;
  onChange: (value: Value) => void;
}) {
  const id = useId();
  const tabs = useRef(new Map<Value, HTMLButtonElement>());

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = items.findIndex((item) => item.value === value);
    const last = items.length - 1;
    const target = event.key === "ArrowRight"
      ? (current === last ? 0 : current + 1)
      : event.key === "ArrowLeft"
        ? (current === 0 ? last : current - 1)
        : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (target === null) return;
    event.preventDefault();
    const next = items[target].value;
    onChange(next);
    tabs.current.get(next)?.focus();
  }

  return (
    <div data-ui="tabs" className="grid min-w-0 grid-cols-1 gap-4">
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={handleKeyDown}
        className="flex min-w-0 flex-wrap gap-x-6 border-b border-line"
      >
        {items.map((item) => {
          const selected = item.value === value;
          return (
            <button
              key={item.value}
              ref={(element) => {
                if (element) tabs.current.set(item.value, element);
                else tabs.current.delete(item.value);
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${item.value}`}
              aria-selected={selected}
              aria-controls={`${id}-panel-${item.value}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.value)}
              className="ui-tab"
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {items.map((item) => (
        <div
          key={item.value}
          role="tabpanel"
          id={`${id}-panel-${item.value}`}
          aria-labelledby={`${id}-tab-${item.value}`}
          hidden={item.value !== value}
          className="min-w-0"
        >
          {item.content}
        </div>
      ))}
    </div>
  );
}
