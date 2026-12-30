/** UiDateRangePicker's model: inclusive dates in the API format (`yyyy-MM-dd`). */
export interface DateRangeValue {
  start: string;
  end: string;
  /** With `withTime`: the start's time of day, `HH:mm` (00:00 when missing). */
  startTime?: string;
  /** With `withTime`: the end's time of day, `HH:mm`, inclusive to the end of that minute (23:59 when missing). */
  endTime?: string;
}
