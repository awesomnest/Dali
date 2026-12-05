/** Retain the entered civil date and known offset alongside the normalized instant. */
export function executionTime(value:unknown):{occurredAt:string;localDate:string;utcOffsetMinutes:number} {
  if(typeof value!=='string')throw new RangeError('Execution time requires a known UTC offset');
  const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if(!match || match[7]==='-00:00')throw new RangeError('Execution time requires a known UTC offset');
  const [,y,m,d,h,minute,second,zone,sign,offsetHour,offsetMinute]=match;
  const year=Number(y),month=Number(m),day=Number(d),calendar=new Date(0);
  calendar.setUTCFullYear(year,month-1,day);
  const instant=Date.parse(value);
  if(year<1||calendar.getUTCFullYear()!==year||calendar.getUTCMonth()!==month-1||calendar.getUTCDate()!==day||Number(h)>23||Number(minute)>59||Number(second)>59||(zone!=='Z'&&(Number(offsetHour)>14||Number(offsetMinute)>59||(Number(offsetHour)===14&&Number(offsetMinute)!==0)))||!Number.isFinite(instant))throw new RangeError('Invalid execution timestamp');
  const utcOffsetMinutes=zone==='Z'?0:(sign==='-'?-1:1)*(Number(offsetHour)*60+Number(offsetMinute));
  return {occurredAt:new Date(instant).toISOString(),localDate:`${y}-${m}-${d}`,utcOffsetMinutes};
}
