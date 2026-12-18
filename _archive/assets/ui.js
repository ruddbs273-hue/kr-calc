// 화면 공통: 금액 입력에 쉼표 넣기, 숫자 읽기, 원 표시
(function () {
  "use strict";
  function digits(text) {
    return String(text || "").replace(/[^0-9]/g, "");
  }
  function won(n) {
    return Math.round(n).toLocaleString("ko-KR");
  }
  function num(el) {
    var v = digits(el.value);
    return v ? Number(v) : 0;
  }
  function today() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  document.querySelectorAll('input[data-money]').forEach(function (el) {
    el.addEventListener("input", function () {
      var v = digits(el.value);
      el.value = v ? Number(v).toLocaleString("ko-KR") : "";
    });
  });
  window.KrUI = { won: won, num: num, today: today };
})();
