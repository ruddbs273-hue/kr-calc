// 계산기 시험: node tests/run-tests.js
// 기대값은 손으로 계산한 값이에요. 계산식을 바꾸면 여기 숫자도 손으로 다시 확인해요.
const assert = require("node:assert/strict");
const C = require("../assets/calc.js");

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("ok  " + name);
}

check("addMonths는 말일을 맞춰요", () => {
  assert.equal(C.addMonths(C.parseDate("2025-05-31"), -3).toISOString().slice(0, 10), "2025-02-28");
  assert.equal(C.addMonths(C.parseDate("2024-05-31"), -3).toISOString().slice(0, 10), "2024-02-29");
  assert.equal(C.addMonths(C.parseDate("2025-01-31"), 1).toISOString().slice(0, 10), "2025-02-28");
  assert.equal(C.parseDate("2025-02-30"), null);
});

check("퇴직금: 월 300만 원, 만 3년(1095일), 상여 연 120만 원", () => {
  // 퇴직일 2026-01-01, 3개월 = 2025-10-01~12-31 = 92일
  // (9,000,000 + 1,200,000×3/12) ÷ 92 = 101,086.96원 → × 30 × 1095/365 = 9,097,826원
  const r = C.severancePay({ startDate: "2023-01-02", lastWorkDate: "2025-12-31", wages3m: 9000000, bonusYear: 1200000 });
  assert.equal(r.retireDate, "2026-01-01");
  assert.equal(r.serviceDays, 1095);
  assert.equal(r.periodStart, "2025-10-01");
  assert.equal(r.periodDays, 92);
  assert.equal(r.includedWages, 9300000);
  assert.equal(r.amount, 9097826);
});

check("퇴직금: 연차수당 3/12, 딱 1년", () => {
  // 2024-03-01 입사, 2025-02-28 마지막 근무 → 퇴직일 2025-03-01, 365일 (윤일 2024-02-29는 입사 전)
  // 3개월 = 2024-12-01~2025-02-28 = 90일. (7,500,000 + 400,000×3/12) ÷ 90 = 84,444.44 → ×30×365/365 = 2,533,333원
  const r = C.severancePay({ startDate: "2024-03-01", lastWorkDate: "2025-02-28", wages3m: 7500000, leavePay: 400000 });
  assert.equal(r.serviceDays, 365);
  assert.equal(r.periodDays, 90);
  assert.equal(r.eligible, true);
  assert.equal(r.amount, 2533333);
});

check("퇴직금: 1년 미만이면 0원", () => {
  const r = C.severancePay({ startDate: "2025-03-01", lastWorkDate: "2026-02-27", wages3m: 6000000 });
  assert.equal(r.serviceDays, 364);
  assert.equal(r.eligible, false);
  assert.equal(r.amount, 0);
});

check("퇴직금: 1일 통상임금이 더 크면 통상임금으로", () => {
  const r = C.severancePay({ startDate: "2020-01-01", lastWorkDate: "2025-12-31", wages3m: 6000000, dailyOrdinaryWage: 80000 });
  assert.ok(r.dailyAverage < 80000);
  assert.equal(r.usedOrdinary, true);
  // 80,000 × 30 × 2192/365 = 14,413,150.68 → 14,413,150
  assert.equal(r.serviceDays, 2192);
  assert.equal(r.amount, 14413150);
});

check("퇴직금: 잘못된 입력", () => {
  assert.ok(C.severancePay({ startDate: "2025-01-01", lastWorkDate: "2024-12-31", wages3m: 1 }).error);
  assert.ok(C.severancePay({ startDate: "2025-01-01", lastWorkDate: "2026-12-31", wages3m: 0 }).error);
});

check("주휴수당: 2027년 최저임금 10,700원", () => {
  const full = C.weeklyHolidayPay({ hourlyWage: 10700, weeklyHours: 40, year: 2027 });
  assert.equal(full.holidayHours, 8);
  assert.equal(full.weeklyPay, 85600);
  assert.equal(full.monthlyHours, 209);
  assert.equal(full.monthlyTotal, 2236300); // 고용노동부 월 환산액과 같아요
  assert.equal(full.belowMinimum, false);

  const part = C.weeklyHolidayPay({ hourlyWage: 10700, weeklyHours: 20, year: 2027 });
  assert.equal(part.holidayHours, 4);
  assert.equal(part.weeklyPay, 42800);

  const over = C.weeklyHolidayPay({ hourlyWage: 10700, weeklyHours: 45, year: 2027 });
  assert.equal(over.holidayHours, 8);

  const none = C.weeklyHolidayPay({ hourlyWage: 10700, weeklyHours: 14, year: 2027 });
  assert.equal(none.eligible, false);
  assert.equal(none.weeklyPay, 0);

  assert.equal(C.weeklyHolidayPay({ hourlyWage: 10500, weeklyHours: 20, year: 2027 }).belowMinimum, true);
  assert.equal(C.weeklyHolidayPay({ hourlyWage: 10320, weeklyHours: 20, year: 2026 }).belowMinimum, false);
});

check("연차: 근속 연수별 일수", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 10, 20, 21, 30].map(C.annualLeaveForYear), [15, 15, 16, 16, 17, 19, 24, 25, 25]);
});

check("연차: 1년 되기 하루 전과 당일", () => {
  const before = C.annualLeave({ startDate: "2024-03-15", asOfDate: "2025-03-14" });
  assert.equal(before.monthlyGranted, 11);
  assert.equal(before.completedYears, 0);
  assert.equal(before.thisYearDays, 11);
  assert.equal(before.next.date, "2025-03-15");
  assert.equal(before.next.days, 15);

  const on = C.annualLeave({ startDate: "2024-03-15", asOfDate: "2025-03-15" });
  assert.equal(on.completedYears, 1);
  assert.equal(on.thisYearDays, 15);
  assert.equal(on.totalGranted, 26);
  assert.equal(on.next.date, "2026-03-15");
});

check("연차: 말일 입사는 민법대로 다음 달 1일에 생겨요", () => {
  const g = (s, m) => C.grantDate(C.parseDate(s), m).toISOString().slice(0, 10);
  assert.equal(g("2025-03-15", 1), "2025-04-15");
  assert.equal(g("2025-10-31", 1), "2025-12-01"); // 11/31 없음 → 11/30에 끝나 12/1에 생김
  assert.equal(g("2025-01-31", 1), "2025-03-01");
  assert.equal(g("2024-02-29", 12), "2025-03-01");
  const r = C.annualLeave({ startDate: "2025-10-31", asOfDate: "2025-12-31" });
  assert.equal(r.monthlyGranted, 2); // 12-01, 12-31
});

check("연차: 10년 근속", () => {
  const r = C.annualLeave({ startDate: "2016-01-04", asOfDate: "2026-01-04" });
  assert.equal(r.completedYears, 10);
  assert.equal(r.thisYearDays, 19);
});

console.log(`\n${passed}개 시험 모두 통과`);
