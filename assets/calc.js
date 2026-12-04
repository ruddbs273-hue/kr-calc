// 생활 계산기 공통 계산 함수. 브라우저와 Node(시험) 양쪽에서 같은 코드를 써요.
// 매년 바뀌는 값은 RATES에만 모아요. 값을 바꿀 때는 출처와 고시일도 같이 고쳐요.
(function (root) {
  "use strict";

  var RATES = {
    minimumWage: {
      2026: { hourly: 10320, source: "고용노동부 고시 (2025-08)", note: "2026-01-01~12-31" },
      2027: { hourly: 10700, source: "고용노동부 고시 (2026-08-05)", note: "2027-01-01~12-31" },
    },
    // 근로기준법 시행령: 월 환산 기준시간 (주 40시간 + 주휴 8시간) × 365/7/12
    monthlyStandardHours: 209,
  };

  var DAY_MS = 24 * 60 * 60 * 1000;

  /** "YYYY-MM-DD" → UTC 자정 Date. 잘못된 날짜면 null. */
  function parseDate(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || "").trim());
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return d;
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * DAY_MS);
  }

  function daysBetween(from, to) {
    return Math.round((to.getTime() - from.getTime()) / DAY_MS);
  }

  /** 달력 기준으로 n개월 전·후. 그 달에 같은 날이 없으면 말일로 맞춰요 (예: 5/31의 3개월 전 → 2/28). */
  function addMonths(date, months) {
    var y = date.getUTCFullYear();
    var mo = date.getUTCMonth() + months;
    var target = new Date(Date.UTC(y, mo, 1));
    var lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(date.getUTCDate(), lastDay)));
  }

  /**
   * 입사일부터 n개월을 채운 다음 날 (연차가 생기는 날). 민법 제160조:
   * 기간은 기산일에 해당하는 날의 전날로 끝나고, 해당하는 날이 없으면 그 달 말일로 끝나요.
   * 예: 3/15 입사 → 1개월은 4/14에 끝나 4/15에 생김. 1/31 입사 → 2/28에 끝나 3/1에 생김.
   */
  function grantDate(start, months) {
    var y = start.getUTCFullYear();
    var mo = start.getUTCMonth() + months;
    var target = new Date(Date.UTC(y, mo, 1));
    var lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    if (start.getUTCDate() <= lastDay) return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), start.getUTCDate()));
    return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 1));
  }

  function fmtDate(date) {
    return date.toISOString().slice(0, 10);
  }

  /**
   * 퇴직금 (근로자퇴직급여 보장법 제8조, 근로기준법 제2조 평균임금)
   * 1일 평균임금 = (퇴직 전 3개월 임금 총액 + 연간 상여금 × 3/12 + 연차수당 × 3/12) ÷ 그 3개월의 총일수
   * 퇴직금 = 1일 평균임금 × 30 × (재직일수 ÷ 365)
   * 퇴직일은 마지막 근무일의 다음 날이에요.
   */
  function severancePay(input) {
    var start = parseDate(input.startDate);
    var lastDay = parseDate(input.lastWorkDate);
    if (!start || !lastDay) return { error: "입사일과 마지막 근무일을 날짜로 넣어 주세요." };
    if (lastDay < start) return { error: "마지막 근무일이 입사일보다 빨라요." };
    var wages3m = Number(input.wages3m) || 0;
    var bonusYear = Number(input.bonusYear) || 0;
    var leavePay = Number(input.leavePay) || 0;
    if (wages3m <= 0) return { error: "퇴직 전 3개월 임금 총액을 넣어 주세요." };
    if (wages3m < 0 || bonusYear < 0 || leavePay < 0) return { error: "금액은 0 이상이어야 해요." };

    var retireDate = addDays(lastDay, 1);
    var serviceDays = daysBetween(start, retireDate);
    var periodStart = addMonths(retireDate, -3);
    var periodDays = daysBetween(periodStart, retireDate);
    var included = wages3m + (bonusYear * 3) / 12 + (leavePay * 3) / 12;
    var dailyAverage = included / periodDays;
    var dailyOrdinary = Number(input.dailyOrdinaryWage) || 0;
    var usedOrdinary = dailyOrdinary > dailyAverage;
    var dailyWage = usedOrdinary ? dailyOrdinary : dailyAverage;
    var eligible = serviceDays >= 365;
    var amount = eligible ? Math.floor(dailyWage * 30 * (serviceDays / 365)) : 0;
    return {
      eligible: eligible,
      retireDate: fmtDate(retireDate),
      serviceDays: serviceDays,
      periodStart: fmtDate(periodStart),
      periodEnd: fmtDate(lastDay),
      periodDays: periodDays,
      includedWages: Math.round(included),
      dailyAverage: dailyAverage,
      usedOrdinary: usedOrdinary,
      dailyWage: dailyWage,
      amount: amount,
    };
  }

  /**
   * 주휴수당 (근로기준법 제55조, 시행령 제30조)
   * 주 소정근로시간 15시간 이상이고 그 주 소정근로일을 개근하면 1일분 유급휴일.
   * 주휴시간 = 주 소정근로시간 ÷ 40 × 8 (40시간 이상이면 8시간)
   */
  function weeklyHolidayPay(input) {
    var hourly = Number(input.hourlyWage) || 0;
    var hours = Number(input.weeklyHours) || 0;
    if (hourly <= 0) return { error: "시급을 넣어 주세요." };
    if (hours <= 0 || hours > 52) return { error: "주 소정근로시간은 0보다 크고 52 이하로 넣어 주세요." };
    var eligible = hours >= 15;
    var holidayHours = eligible ? (Math.min(hours, 40) / 40) * 8 : 0;
    var weekly = Math.round(holidayHours * hourly);
    var weeksPerMonth = 365 / 7 / 12;
    // 월 환산 시간은 반올림해요 (주 40시간이면 (40+8) × 365/7/12 = 208.6 → 209시간, 고용노동부 월 환산과 같음)
    var monthlyHours = Math.round((hours + holidayHours) * weeksPerMonth);
    var year = String(input.year || "");
    var min = RATES.minimumWage[year];
    return {
      eligible: eligible,
      holidayHours: holidayHours,
      weeklyPay: weekly,
      monthlyPay: Math.round(holidayHours * weeksPerMonth * hourly),
      weeklyTotal: Math.round(hours * hourly + weekly),
      monthlyHours: monthlyHours,
      monthlyTotal: monthlyHours * hourly,
      belowMinimum: min ? hourly < min.hourly : false,
      minimumWage: min ? min.hourly : null,
    };
  }

  /**
   * 연차휴가 일수 (근로기준법 제60조, 입사일 기준, 상시 5명 이상 사업장)
   * - 1년 미만(또는 1년간 80% 미만 출근): 1개월 개근마다 1일, 최대 11일
   * - 1년간 80% 이상 출근: 15일
   * - 3년 이상: 최초 1년을 넘는 계속근로 2년마다 1일 가산, 총 25일 한도
   * 개근·80% 출근을 가정해요. 연차는 해당 기간을 채운 다음 날 생겨요.
   */
  function annualLeaveForYear(completedYears) {
    if (completedYears < 1) return 0;
    return Math.min(25, 15 + Math.floor((completedYears - 1) / 2));
  }

  function annualLeave(input) {
    var start = parseDate(input.startDate);
    var asOf = parseDate(input.asOfDate);
    if (!start || !asOf) return { error: "입사일과 기준일을 날짜로 넣어 주세요." };
    if (asOf < start) return { error: "기준일이 입사일보다 빨라요." };

    var firstYearMonthly = [];
    for (var m = 1; m <= 11; m++) {
      var grant = grantDate(start, m);
      firstYearMonthly.push({ month: m, date: fmtDate(grant), granted: grant <= asOf });
    }
    var monthlyGranted = firstYearMonthly.filter(function (x) { return x.granted; }).length;

    // 이미 생긴 해마다 한 줄, 그리고 다음에 생길 해 한 줄
    var years = [];
    var completed = 0;
    for (var y = 1; y <= 45; y++) {
      var date = grantDate(start, 12 * y);
      var granted = date <= asOf;
      years.push({ year: y, date: fmtDate(date), days: annualLeaveForYear(y), granted: granted });
      if (!granted) break;
      completed = y;
    }
    var next = years.filter(function (x) { return !x.granted; })[0] || null;
    return {
      completedYears: completed,
      monthlyGranted: monthlyGranted,
      firstYearMonthly: firstYearMonthly,
      thisYearDays: completed >= 1 ? annualLeaveForYear(completed) : monthlyGranted,
      years: years,
      next: next,
      totalGranted: monthlyGranted + years.filter(function (x) { return x.granted; }).reduce(function (s, x) { return s + x.days; }, 0),
    };
  }

  var api = {
    RATES: RATES,
    parseDate: parseDate,
    addMonths: addMonths,
    grantDate: grantDate,
    severancePay: severancePay,
    weeklyHolidayPay: weeklyHolidayPay,
    annualLeave: annualLeave,
    annualLeaveForYear: annualLeaveForYear,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KrCalc = api;
})(this);
