import { describe, expect, it } from "vitest";
import { isCalendarDay } from "@/lib/calendar-days";
import { everyDay, specialFirstEachDay } from "@/lib/whats-on-view";

// Calendar days aren't events to go to (decision 0049): taken from What's
// on and folded away on the mandir's page.

const day = (title: string) => isCalendarDay({ title, all_day: true });

describe("isCalendarDay", () => {
  it("knows the days a mandir's calendar marks", () => {
    for (const title of [
      "Ekadashi",
      "Sukla Ekathasi",
      "Fasting for Sat-tila Ekadasi",
      "Purnima",
      "Pournami",
      "Full Moon",
      "Amavas",
      "Sankashti Chaturthi",
      "Masik Shivratri",
      "Soma Pradosham",
      "Karthigai",
      "Nom (Posh Sud)",
      "Atham/Nom (Fagan Sud)",
      "Ekadashi/Baras (Posh Sud)",
      "Sankranti (Magha)",
      "Srila Prabhupada -- Disappearance",
      "Katyayani vrata begins",
      "Christmas",
    ]) {
      expect(day(title), title).toBe(true);
    }
  });

  it("keeps the festivals and occasions people go to", () => {
    for (const title of [
      "Guru Purnima",
      "Ganesh Chaturthi",
      "Ram Navami",
      "Krishna Janmashtami",
      "Durga Ashtami",
      "Karthigai Deepam",
      "Gita Jayanti & Mokshada Ekadashi",
      "Vaikunta Ekadasi",
      "Maha Shivratri",
      "Makar Sankranti",
      "Holika Dahan",
      "Radhastami: Appearance of Srimati Radharani",
      "Purnima Satyanarayan Katha",
      "Ekadashi bhajan",
      "Christmas celebration",
      "Diwali",
    ]) {
      expect(day(title), title).toBe(false);
    }
  });

  it("counts an Ekadashi with a time as an event", () => {
    expect(isCalendarDay({ title: "Ekadashi", all_day: false })).toBe(false);
  });
});

describe("specialFirstEachDay", () => {
  const at = (day: string, time: string) => `${day}T${time}:00Z`;
  const e = (
    id: string,
    starts: string,
    recurrence: string | null = null,
    origin: string | null = "mandir",
  ) => ({ id, next_starts_at: starts, recurrence, origin });

  it("knows an everyday event", () => {
    expect(everyDay(e("a", at("2027-01-04", "07:00"), null, "aarti"))).toBe(
      true,
    );
    expect(
      everyDay(e("b", at("2027-01-04", "07:00"), "RRULE:FREQ=DAILY")),
    ).toBe(true);
    expect(
      everyDay(e("c", at("2027-01-04", "07:00"), "RRULE:FREQ=WEEKLY;BYDAY=MO")),
    ).toBe(false);
    expect(everyDay(e("d", at("2027-01-04", "07:00")))).toBe(false);
  });

  it("puts each day's special events before its everyday ones, days in order", () => {
    const list = [
      e("aarti1", at("2027-01-04", "07:00"), "RRULE:FREQ=DAILY"),
      e("aarti2", at("2027-01-04", "08:00"), null, "aarti"),
      e("katha", at("2027-01-04", "18:00")),
      e("weekly", at("2027-01-04", "19:00"), "RRULE:FREQ=WEEKLY;BYDAY=MO"),
      e("aarti3", at("2027-01-05", "07:00"), "RRULE:FREQ=DAILY"),
      e("havan", at("2027-01-05", "10:00")),
    ];
    expect(specialFirstEachDay(list).map((x) => x.id)).toEqual([
      "katha",
      "weekly",
      "aarti1",
      "aarti2",
      "havan",
      "aarti3",
    ]);
  });
});
