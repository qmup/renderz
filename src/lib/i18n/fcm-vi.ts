import type { Locale } from "@/lib/i18n/locale";

/**
 * Official FC Mobile VN Vietnamese terminology (aligned with vn.fcmhub.com/encyclopedia).
 */

export const STAT_GROUP_NAME_VI: Readonly<Record<string, string>> = {
  avg1: "Tốc độ",
  avg2: "Sút",
  avg3: "Chuyền",
  avg4: "Rê bóng",
  avg5: "Phòng ngự",
  avg6: "Thể chất",
};

export const GK_STAT_GROUP_NAME_VI: Readonly<Record<string, string>> = {
  avg1: "Bay Người",
  avg2: "Chọn Vị Trí",
  avg3: "Bắt bóng",
  avg4: "Phản xạ",
  avg5: "Phát bóng",
  avg6: "Thể chất",
};

export const STAT_LABELS_VI: Readonly<Record<string, string>> = {
  acc: "Tăng Tốc",
  spd: "Tốc Độ Chạy",
  fin: "Dứt Điểm",
  lsa: "Sút Xa",
  sho: "Lực Sút",
  pos: "Chọn Vị Trí",
  vol: "Vô-lê",
  pen: "Phạt Đền",
  spa: "Chuyền Ngắn",
  lpa: "Chuyền Dài",
  vis: "Tầm Nhìn",
  cro: "Tạt Bóng",
  cur: "Sút Xoáy",
  frk: "Đá Phạt",
  dri: "Rê Bóng",
  bal: "Thăng Bằng",
  agi: "Khéo Léo",
  rea: "Phản Ứng",
  bac: "Kiểm Soát Bóng",
  mrk: "Kèm Người",
  stt: "Tắc Bóng Đứng",
  slt: "Xoạc Bóng",
  awr: "Truy Cản",
  hea: "Đánh Đầu",
  str: "Sức Mạnh",
  agg: "Quyết Đoán",
  jmp: "Nhảy",
  sta: "Sức Bền",
  gkd: "Thủ Môn Đổ Người",
  gkp: "Thủ Môn Chọn Vị Trí",
  han: "Thủ Môn Bắt Bóng",
  ref: "Thủ Môn Phản Xạ",
  gkk: "Thủ Môn Phát Bóng",
};

/** 22 FC Mobile VN PlayStyles keyed by PLAYSTYLE_* key or lowercase English name. */
export const PLAYSTYLE_VI_BY_KEY: Readonly<Record<string, string>> = {
  PLAYSTYLE_DEFLECTOR: "GK Phá Bóng",
  PLAYSTYLE_SUPER_RUSH: "Băng Lên Cản Phá",
  PLAYSTYLE_CLINICAL_FINISHER: "Sát Thủ Vòng Cấm",
  PLAYSTYLE_PENALTY_EXPERT: "Chuyên Gia Phạt Đền",
  PLAYSTYLE_POWER_SHOT: "Power Shot",
  PLAYSTYLE_FINESSE_SHOT: "Chuyên Gia Cứa Lòng",
  PLAYSTYLE_CHIP_MASTER: "Thánh Lốp Bóng",
  PLAYSTYLE_DEAD_BALL: "Chuyên Gia Đá Phạt",
  PLAYSTYLE_TIKI_TAKA: "Tiki Taka",
  PLAYSTYLE_BULLET_PASS: "Chuyền Uy Lực",
  PLAYSTYLE_WHIPPED_CROSSER: "Tạt Bóng Xoáy",
  PLAYSTYLE_INCISIVE_THROUGH: "Chọc Khe Sắc Bén",
  PLAYSTYLE_DRIVEN_LOB_THROUGH: "Chọc Khe Bổng Sắc Bén",
  PLAYSTYLE_STAND_TACKLE_MASTER: "Đánh Chặn Chủ Động",
  PLAYSTYLE_HARD_TACKLE_MASTER: "Lá Chắn Thép",
  PLAYSTYLE_SLIDE_TACKLE: "Chuyên Gia Xoạc Bóng",
  PLAYSTYLE_SPEED_DRIBBLER: "Siêu Bứt Tốc",
  PLAYSTYLE_TRICKSTER: "Ảo Thuật Gia",
  PLAYSTYLE_INTIMIDATOR: "Cơ Bắp Thép",
  PLAYSTYLE_ACCELERATOR: "Ma Tốc Độ",
  PLAYSTYLE_RELENTLESS_STAMINA: "Người Không Phổi",
  PLAYSTYLE_AERIAL_DEFENSE: "Chuyên Gia Không Chiến",
};

export const PLAYSTYLE_VI_BY_NAME: Readonly<Record<string, string>> = {
  deflector: "GK Phá Bóng",
  "rush out": "Băng Lên Cản Phá",
  "clinical finisher": "Sát Thủ Vòng Cấm",
  "penalty expert": "Chuyên Gia Phạt Đền",
  "power shot": "Power Shot",
  "finesse expert": "Chuyên Gia Cứa Lòng",
  "chip shot": "Thánh Lốp Bóng",
  "dead ball": "Chuyên Gia Đá Phạt",
  "tiki taka": "Tiki Taka",
  "bullet pass": "Chuyền Uy Lực",
  "whipped cross": "Tạt Bóng Xoáy",
  "incisive through pass": "Chọc Khe Sắc Bén",
  "driven lob through": "Chọc Khe Bổng Sắc Bén",
  anticipate: "Đánh Chặn Chủ Động",
  guardian: "Lá Chắn Thép",
  "slide tackle": "Chuyên Gia Xoạc Bóng",
  rapid: "Siêu Bứt Tốc",
  trickster: "Ảo Thuật Gia",
  bruiser: "Cơ Bắp Thép",
  accelerator: "Ma Tốc Độ",
  relentless: "Người Không Phổi",
  "precision header": "Chuyên Gia Không Chiến",
};

/** 25 FC Mobile VN Traits (Chỉ số ẩn) keyed by traits_title_* key or lowercase English name. */
export const TRAIT_VI_BY_KEY: Readonly<Record<string, string>> = {
  traits_title_1: "Ném Biên Xa",
  traits_title_2: "Sút Phạt Căng",
  traits_title_4: "Dễ Chấn Thương",
  traits_title_5: "Siêu Bền Bỉ",
  traits_title_6: "Tránh Chân Không Thuận",
  traits_title_7: "Thường Xuyên Xoạc Bóng",
  traits_title_8: "Phá Bẫy Việt Vị",
  traits_title_9: "Cá Nhân",
  traits_title_10: "Lãnh Đạo",
  traits_title_12: "Tạt Bóng Sớm",
  traits_title_13: "Sút Xoáy",
  traits_title_14: "Tinh Tế",
  traits_title_15: "Chuyền Dài Tốt",
  traits_title_16: "Sút Xa Tốt",
  traits_title_17: "Rê bóng nhanh",
  traits_title_18: "Kiến Tạo",
  traits_title_19: "Dâng Cao Khi Phạt Góc",
  traits_title_20: "Đấm Bóng",
  traits_title_21: "GK Ném Xa",
  traits_title_22: "Đánh Đầu Mạnh",
  traits_title_23: "GK Đối Mặt",
  traits_title_24: "Ném Biên Mạnh",
  traits_title_25: "Sút Má Ngoài",
  traits_title_28: "Nỗ Lực Đến Cùng",
  traits_title_29: "Siêu Cản Phá",
};

export const TRAIT_VI_BY_NAME: Readonly<Record<string, string>> = {
  "long throw": "Ném Biên Xa",
  "powerful driven free kick": "Sút Phạt Căng",
  "injury prone": "Dễ Chấn Thương",
  "solid player": "Siêu Bền Bỉ",
  "avoids weaker foot": "Tránh Chân Không Thuận",
  "dives into tackles": "Thường Xuyên Xoạc Bóng",
  "tries to beat offside trap": "Phá Bẫy Việt Vị",
  selfish: "Cá Nhân",
  leadership: "Lãnh Đạo",
  "early crosser": "Tạt Bóng Sớm",
  "finesse shot": "Sút Xoáy",
  flair: "Tinh Tế",
  "long passer": "Chuyền Dài Tốt",
  "long shot taker": "Sút Xa Tốt",
  "speed dribbler": "Rê bóng nhanh",
  "play maker": "Kiến Tạo",
  playmaker: "Kiến Tạo",
  "pushes up for corners": "Dâng Cao Khi Phạt Góc",
  puncher: "Đấm Bóng",
  "long thrower (gk)": "GK Ném Xa",
  "power header": "Đánh Đầu Mạnh",
  "one on ones (gk)": "GK Đối Mặt",
  "giant throw": "Ném Biên Mạnh",
  "outside foot shot": "Sút Má Ngoài",
  "second wind": "Nỗ Lực Đến Cùng",
  "acrobatic clearance": "Siêu Cản Phá",
};

/** 17 FC Mobile VN Signature / Skill Moves (Động tác kỹ thuật). */
export const SKILL_MOVE_VI_BY_NAME: Readonly<Record<string, string>> = {
  elastico: "Elastico",
  "turn and spin": "Xoay bóng 90 độ",
  "flair rainbow": "Rainbow Phong Cách",
  "heel to heel flick": "Heel to Heel",
  "lane change": "La Croqueta",
  rainbow: "Rainbow",
  "drag back spin": "Giật Bóng Xoay Người",
  roulette: "Roulette",
  "feint and exit": "Rê Bóng - Ngả Người",
  "heel chop": "Ronaldo Chop",
  "lateral heel to heel": "Đẩy Gót Qua Gót",
  "stepover and exit": "Đảo Chân Bứt Tốc",
  "ball roll": "Lăn bóng",
  "open up fake shot": "Rê Bóng - Giả Sút",
  "hard stop": "Dừng Bóng",
  "flick up jog": "Hất Bóng",
  "knock on": "Đẩy Bóng Dài",
};

/** Skill point node names (Phân bổ kỹ năng) localized for Vietnamese UI. */
export const SKILL_NODE_VI_BY_NAME: Readonly<Record<string, string>> = {
  scoring: "Dứt Điểm",
  shooting: "Sút",
  passing: "Chuyền",
  dribbling: "Rê Bóng",
  defending: "Phòng Ngự",
  physical: "Thể Chất",
  crossing: "Tạt Bóng",
  awareness: "Truy Cản",
  header: "Đánh Đầu",
  "long shot": "Sút Xa",
  striker: "Tiền Đạo",
  "advance forward": "Tiền Đạo Cắm",
  poacher: "Sát Thủ Vòng Cấm",
  "target forward": "Tiền Đạo Mục Tiêu",
  "false 9": "Số 9 Ảo",
  "shadow striker": "Hộ Công",
  playmaker: "Kiến Thiết",
  "deep-lying playmaker": "Kiến Thiết Lùi Sâu",
  "box-to-box": "Con Thoi",
  "central midfielder": "Tiền Vệ Trung Tâm",
  "attacking midfielder": "Tiền Vệ Công",
  "defensive midfielder": "Tiền Vệ Thủ",
  holding: "Tiền Vệ Mỏ Neo",
  "wide midfielder": "Tiền Vệ Cánh",
  "complete wide midfielder": "Tiền Vệ Cánh Toàn Diện",
  "half-winger": "Tiền Vệ Lệch Cánh",
  winger: "Chạy Cánh",
  "inverted winger": "Chạy Cánh Đảo Chân",
  "traditional winger": "Chạy Cánh Thuần",
  defender: "Hậu Vệ",
  "centre back": "Trung Vệ",
  "ball-playing defender": "Trung Vệ Chơi Chân",
  stopper: "Trung Vệ Quét",
  fullback: "Hậu Vệ Biên",
  "complete fullback": "Hậu Vệ Biên Toàn Diện",
  wingback: "Hậu Vệ Cánh Công",
  falseback: "Hậu Vệ Biên Bó Trong",
  "goal keeper": "Thủ Môn",
  "shot stopper": "Cản Phá Cú Sút",
  "gk passing": "Phát Bóng (GK)",
  "gk kicking": "Phát Bóng Dài (GK)",
  "gk ball-playing": "Chơi Chân (GK)",
  "gk rush": "Băng Ra (GK)",
  highballs: "Bắt Bóng Bổng",
};

const FOOT_VI: Readonly<Record<string, string>> = {
  left: "Trái",
  right: "Phải",
  either: "Hai chân",
};

const WORK_RATE_VI: Readonly<Record<string, string>> = {
  high: "Cao",
  med: "Vừa",
  medium: "Vừa",
  low: "Thấp",
};

export function translatePlayStyleName(
  style: { key?: string; name?: string },
  locale: Locale,
): string | undefined {
  if (locale !== "vi") {
    return undefined;
  }
  if (style.key) {
    const byKey = PLAYSTYLE_VI_BY_KEY[style.key.trim().toUpperCase()];
    if (byKey) {
      return byKey;
    }
  }
  if (style.name) {
    const byName = PLAYSTYLE_VI_BY_NAME[style.name.trim().toLowerCase()];
    if (byName) {
      return byName;
    }
  }
  return undefined;
}

export function translateTraitName(
  trait: { id?: string; key?: string; name?: string },
  locale: Locale,
): string | undefined {
  if (locale !== "vi") {
    return undefined;
  }
  if (trait.key) {
    const byKey = TRAIT_VI_BY_KEY[trait.key.trim().toLowerCase()];
    if (byKey) {
      return byKey;
    }
  }
  if (trait.id) {
    const byId = TRAIT_VI_BY_KEY[`traits_title_${trait.id.trim()}`];
    if (byId) {
      return byId;
    }
  }
  if (trait.name) {
    const byName = TRAIT_VI_BY_NAME[trait.name.trim().toLowerCase()];
    if (byName) {
      return byName;
    }
  }
  return undefined;
}

export function translateSkillName(name: string, locale: Locale): string {
  if (locale !== "vi") {
    return name;
  }
  const normalized = name.trim().toLowerCase();
  return (
    SKILL_NODE_VI_BY_NAME[normalized] ??
    SKILL_MOVE_VI_BY_NAME[normalized] ??
    name
  );
}

export function translateFoot(label: string | undefined, locale: Locale): string | undefined {
  if (!label || locale !== "vi") {
    return label;
  }
  return FOOT_VI[label.trim().toLowerCase()] ?? label;
}

export function translateWorkRate(label: string | undefined, locale: Locale): string | undefined {
  if (!label || locale !== "vi") {
    return label;
  }
  return WORK_RATE_VI[label.trim().toLowerCase()] ?? label;
}
