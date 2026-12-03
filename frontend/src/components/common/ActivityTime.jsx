import { getActivityTimeDisplay } from '../../utils/activities';

// Relative activity time ("5 min ago") with the exact date/time as a hover tooltip.
// `now` comes from the parent's useNow() so one timer refreshes the whole list.
export default function ActivityTime({ activity, now, className }) {
  const { label, title } = getActivityTimeDisplay(activity, now);
  return (
    <span className={className} title={title}>
      {label}
    </span>
  );
}
