// Knight School — tiny booking-page script
(function () {
  var slots = document.querySelectorAll(".slot");
  var selected = null;

  slots.forEach(function (slot) {
    slot.addEventListener("click", function () {
      slots.forEach(function (s) { s.classList.remove("selected"); });
      slot.classList.add("selected");
      selected = slot.getAttribute("data-time");
    });
  });

  var submit = document.getElementById("submit-btn");
  if (submit) {
    submit.addEventListener("click", function () {
      window.location.href = "thanks.html";
    });
  }
})();
