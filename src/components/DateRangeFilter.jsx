function DateRangeFilter({ fromDate, toDate, onFromDateChange, onToDateChange }) {
  const isInvalidRange = fromDate && toDate && fromDate > toDate;

  return (
    <fieldset className="text-sm font-semibold sm:col-span-2 lg:col-span-2">
      <legend>Select date</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label>
          <span className="text-xs font-medium text-[#6B352A]/75">
            From date
          </span>
          <input
            className="mt-1 w-full rounded-xl border border-[#6B352A]/30 px-3 py-3 font-normal outline-none focus:border-[#6B352A]"
            max={toDate || undefined}
            onChange={(event) => onFromDateChange(event.target.value)}
            type="date"
            value={fromDate}
          />
        </label>
        <label>
          <span className="text-xs font-medium text-[#6B352A]/75">
            To date
          </span>
          <input
            className="mt-1 w-full rounded-xl border border-[#6B352A]/30 px-3 py-3 font-normal outline-none focus:border-[#6B352A]"
            min={fromDate || undefined}
            onChange={(event) => onToDateChange(event.target.value)}
            type="date"
            value={toDate}
          />
        </label>
      </div>
      <p className="mt-1 text-xs font-normal text-[#6B352A]/70">
        Filters by due date.
      </p>
      {isInvalidRange && (
        <p className="mt-1 text-xs font-normal text-red-700" role="alert">
          From date must be on or before to date.
        </p>
      )}
    </fieldset>
  );
}

export default DateRangeFilter;
