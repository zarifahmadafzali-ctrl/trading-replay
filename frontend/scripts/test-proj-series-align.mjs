/** Ensures projection series = session bars + future pad times (order-preserving). */
function projectionSeriesTimes(bars, futureTimes) {
  return [...bars.map((b) => ({ time: b.time })), ...futureTimes.map((t) => ({ time: t }))];
}
function assert(c, m) {
  if (!c) throw new Error(m);
}
const bars = [{ time: 100 }, { time: 200 }, { time: 300 }];
const future = [400, 500];
const series = projectionSeriesTimes(bars, future);
assert(series.length === 5, "length");
assert(series[0].time === 100 && series[2].time === 300, "session times first");
assert(series[3].time === 400 && series[4].time === 500, "future tail");
assert(series.length === bars.length + future.length, "1:1 with setData shape");
console.log("test-proj-series-align: PASS");
