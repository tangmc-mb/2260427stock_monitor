function getChinaParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    weekday: "short"
  });

  const parts = formatter.formatToParts(date);
  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  }

  const weekdayMap = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7
  };

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
    weekday: weekdayMap[values.weekday],
    displayDate: `${values.year}-${values.month}-${values.day}`,
    displayTime: `${values.hour}:${values.minute}:${values.second}`
  };
}

function chinaDateToUtcDate(year, month, day, hour = 0, minute = 0, second = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour - 8, minute, second));
}

function addChinaDays(year, month, day, amount) {
  const utcDate = chinaDateToUtcDate(year, month, day);
  utcDate.setUTCDate(utcDate.getUTCDate() + amount);
  const shifted = getChinaParts(utcDate);
  return {
    year: shifted.year,
    month: shifted.month,
    day: shifted.day,
    weekday: shifted.weekday
  };
}

function minutesOfDay(parts) {
  return parts.hour * 60 + parts.minute;
}

function isTradingSession(date = new Date()) {
  const parts = getChinaParts(date);
  if (parts.weekday >= 6) {
    return false;
  }

  const minute = minutesOfDay(parts);
  const morningOpen = 9 * 60 + 30;
  const morningClose = 11 * 60 + 30;
  const afternoonOpen = 13 * 60;
  const afternoonClose = 15 * 60;

  return (
    (minute >= morningOpen && minute <= morningClose) ||
    (minute >= afternoonOpen && minute <= afternoonClose)
  );
}

function getNextTradingStart(date = new Date()) {
  const parts = getChinaParts(date);
  const minute = minutesOfDay(parts);

  if (parts.weekday >= 6) {
    const daysToMonday = 8 - parts.weekday;
    const nextDay = addChinaDays(parts.year, parts.month, parts.day, daysToMonday);
    return chinaDateToUtcDate(nextDay.year, nextDay.month, nextDay.day, 9, 30, 0);
  }

  if (minute < 9 * 60 + 30) {
    return chinaDateToUtcDate(parts.year, parts.month, parts.day, 9, 30, 0);
  }

  if (minute > 11 * 60 + 30 && minute < 13 * 60) {
    return chinaDateToUtcDate(parts.year, parts.month, parts.day, 13, 0, 0);
  }

  if (minute > 15 * 60 || (minute === 15 * 60 && parts.second > 0)) {
    let offset = 1;
    let nextDay = addChinaDays(parts.year, parts.month, parts.day, offset);
    while (nextDay.weekday >= 6) {
      offset += 1;
      nextDay = addChinaDays(parts.year, parts.month, parts.day, offset);
    }
    return chinaDateToUtcDate(nextDay.year, nextDay.month, nextDay.day, 9, 30, 0);
  }

  return date;
}

function formatChinaTimestamp(date = new Date()) {
  const parts = getChinaParts(date);
  return `${parts.displayDate} ${parts.displayTime}`;
}

module.exports = {
  getChinaParts,
  isTradingSession,
  getNextTradingStart,
  formatChinaTimestamp
};
