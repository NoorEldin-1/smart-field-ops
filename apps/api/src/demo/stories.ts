/** Ready-made fault stories for the Demo lab (from the design reference). */
export interface Story {
  id: string;
  nameEn: string;
  nameAr: string;
  assetTag: string;
  fault: string;
  /** Start the fault this many hours ago (night-waste stories need past nights). */
  backdateHours?: number;
}

export const STORIES: Story[] = [
  { id: "bearing", nameEn: "Bearing wear: data-center chiller", nameAr: "تآكل المحامل: مبرّد مركز البيانات", assetTag: "KDC-CH-01", fault: "bearing_wear" },
  { id: "refrigerant", nameEn: "Low refrigerant: server-room unit 2", nameAr: "نقص غاز التبريد: وحدة غرفة الخوادم 2", assetTag: "KDC-CRAC-02", fault: "low_refrigerant" },
  { id: "drain", nameEn: "Blocked drain: server-room unit", nameAr: "انسداد التصريف: وحدة غرفة الخوادم", assetTag: "KDC-CRAC-01", fault: "drain_blocked" },
  { id: "belt", nameEn: "Belt slip: air handling unit", nameAr: "انزلاق السير: وحدة مناولة الهواء", assetTag: "DAT-AHU-01", fault: "belt_slip" },
  { id: "stuck", nameEn: "Stuck vibration sensor", nameAr: "تعلّق مستشعر الاهتزاز", assetTag: "RHT-CH-01", fault: "stuck_sensor" },
  { id: "leak", nameEn: "Hidden leak for 3 nights", nameAr: "تسرب خفي لثلاث ليالٍ", assetTag: "DRC-WM-01", fault: "hidden_leak", backdateHours: 72 },
  { id: "offhours", nameEn: "Level 5 left running at night", nameAr: "الدور 5 يعمل طوال الليل", assetTag: "RHQ-PM-L5", fault: "running_off_hours", backdateHours: 72 },
  { id: "rope", nameEn: "Leak sensor wet: Riyadh HQ", nameAr: "حبل كشف التسرب مبلل: المقر الرئيسي", assetTag: "RHQ-LR-01", fault: "leak_rope_wet" },
];
