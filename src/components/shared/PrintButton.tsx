"use client";

export function PrintButton() {
  return (
    <div className="mb-4 flex gap-2 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-md bg-black px-4 py-2 text-sm font-medium text-white"
      >
        Print
      </button>
      <button
        type="button"
        onClick={() => window.close()}
        className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium"
      >
        Close
      </button>
    </div>
  );
}
