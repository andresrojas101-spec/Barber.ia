"use client";

import { useRef } from "react";
import { setActiveBusiness } from "@/app/(app)/business-actions";

export function BusinessSwitcher({
  options,
  activeId,
}: {
  options: { id: string; name: string }[];
  activeId: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  if (options.length <= 1) {
    return <p className="mt-1 truncate text-xs text-slate-500">{options[0]?.name}</p>;
  }

  return (
    <form ref={formRef} action={setActiveBusiness} className="mt-2">
      <label htmlFor="business_id" className="sr-only">
        Barbería
      </label>
      <select
        id="business_id"
        name="business_id"
        defaultValue={activeId}
        onChange={() => formRef.current?.requestSubmit()}
        className="input py-1.5 text-xs"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </form>
  );
}
