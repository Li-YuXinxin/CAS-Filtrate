// BodyType（S4S 官方部位枚举）→ 中文大类映射
// 枚举值来自 S4Studio.dll 的 S4Studio.Data.IO.CAS.BodyType
"use strict";

// 大类在面板里的展示/排序顺序
const CATEGORY_ORDER = [
  "发型", "头饰", "上衣", "下装", "全身服装", "鞋子",
  "头部配饰", "身体配饰", "眼镜", "手套", "袜子", "妆容", "眼睛", "胡须", "皮肤", "体毛", "纹身", "其他"
];

// 枚举值 → 大类
const BT_CATEGORY = {
  0: "其他",
  1: "头饰", 2: "发型", 3: "头饰", 4: "妆容", 5: "全身服装", 6: "上衣", 7: "下装", 8: "鞋子",
  9: "身体配饰", 10: "头部配饰", 11: "眼镜", 12: "身体配饰", 13: "手套", 14: "身体配饰", 15: "身体配饰",
  16: "头部配饰", 17: "头部配饰", 18: "头部配饰", 19: "头部配饰", 20: "头部配饰", 21: "头部配饰", 22: "身体配饰", 23: "身体配饰",
  24: "身体配饰", 25: "身体配饰", 26: "身体配饰", 27: "身体配饰", 28: "胡须", 29: "妆容", 30: "妆容", 31: "妆容",
  32: "妆容", 33: "妆容", 34: "妆容", 35: "眼睛", 36: "袜子", 37: "妆容", 38: "皮肤", 39: "皮肤",
  40: "皮肤", 41: "皮肤", 42: "袜子", 43: "皮肤", 44: "皮肤", 45: "纹身", 46: "纹身", 47: "纹身",
  48: "纹身", 49: "纹身", 50: "纹身", 51: "纹身", 52: "纹身", 53: "纹身", 54: "纹身", 55: "皮肤",
  56: "皮肤", 57: "皮肤", 58: "皮肤", 59: "其他", 60: "头部配饰", 61: "身体配饰", 62: "皮肤", 63: "眼睛",
  64: "皮肤", 65: "皮肤", 66: "皮肤", 67: "皮肤", 68: "皮肤", 69: "皮肤", 70: "皮肤", 71: "皮肤",
  72: "皮肤", 73: "身体配饰", 74: "身体配饰", 75: "发型", 76: "皮肤", 77: "皮肤", 78: "体毛", 79: "体毛",
  80: "体毛", 81: "体毛", 82: "皮肤", 83: "皮肤", 84: "皮肤", 85: "皮肤", 86: "皮肤", 87: "皮肤",
  88: "身体配饰", 89: "皮肤", 90: "皮肤", 91: "皮肤", 92: "皮肤", 93: "皮肤", 94: "皮肤", 95: "皮肤",
  96: "皮肤", 97: "皮肤", 98: "皮肤", 99: "皮肤", 100: "皮肤", 101: "其他", 102: "其他", 103: "其他",
  104: "其他", 105: "其他", 106: "发型", 107: "发型", 108: "发型", 109: "发型", 110: "头饰",
  111: "其他", 112: "皮肤", 113: "纹身", 114: "身体配饰", 115: "头饰", 116: "皮肤", 117: "身体配饰"
};

// 枚举值 → 官方英文名（调试/核对用）
const BT_NAME = {
  0: "None", 1: "Hat", 2: "Hair", 3: "Head", 4: "Face", 5: "FullBody", 6: "UpperBody",
  7: "LowerBody", 8: "Shoes", 9: "Accessories", 10: "Earrings", 11: "Glasses", 12: "Necklace",
  13: "Gloves", 14: "WristLeft", 15: "WristRight", 16: "LipRingLeft", 17: "LipRingRight",
  18: "NoseRingLeft", 19: "NoseRingRight", 20: "BrowRingLeft", 21: "BrowRingRight",
  22: "IndexFingerLeft", 23: "IndexFingerRight", 24: "RingFingerLeft", 25: "RingFingerRight",
  26: "MiddleFingerLeft", 27: "MiddleFingerRight", 28: "FacialHair", 29: "Lipstick", 30: "Eyeshadow",
  31: "Eyeliner", 32: "Blush", 33: "Facepaint", 34: "Eyebrows", 35: "Eyecolor", 36: "Socks",
  37: "Eyelashes", 38: "SkinDetailCreaseForehead", 39: "SkinDetailFreckles", 40: "SkinDetailDimpleLeft",
  41: "SkinDetailDimpleRight", 42: "Tights", 43: "SkinDetailMoleLipLeft", 44: "SkinDetailMoleLipRight",
  45: "TattooArmLowerLeft", 46: "TattooArmUpperLeft", 47: "TattooArmLowerRight", 48: "TattooArmUpperRight",
  49: "TattooLegLeft", 50: "TattooLegRight", 51: "TattooTorsoBackLower", 52: "TattooTorsoBackUpper",
  53: "TattooTorsoFrontLower", 54: "TattooTorsoFrontUpper", 55: "SkinDetailMoleCheekLeft",
  56: "SkinDetailMoleCheekRight", 57: "SkinDetailCreaseMouth", 58: "SkinOverlay", 59: "FurBody",
  60: "Ears", 61: "Tail", 62: "SkinDetailNoseColor", 63: "EyecolorSecondary", 64: "OccultBrow",
  65: "OccultEyeSocket", 66: "OccultEyeLid", 67: "OccultMouth", 68: "OccultLeftCheek",
  69: "OccultRightCheek", 70: "OccultNeckScar", 71: "ForearmScar", 72: "Acne", 73: "Fingernail",
  74: "Toenail", 75: "HaircolorOverride", 76: "Bite", 77: "BodyFreckles", 78: "BodyHairArm",
  79: "BodyHairLeg", 80: "BodyHairTorsoFront", 81: "BodyHairTorsoBack", 82: "BodyScarArmLeft",
  83: "BodyScarArmRight", 84: "BodyScarTorsoFront", 85: "BodyScarTorsoBack", 86: "BodyScarLegLeft",
  87: "BodyScarLegRight", 88: "AttachmentBack", 89: "SkinDetailAcnePuberty", 90: "ScarFace",
  91: "BirthmarkFace", 92: "BirthmarkTorsoBack", 93: "BirthmarkTorsoFront", 94: "BirthmarkArms",
  95: "MoleFace", 96: "MoleChestUpper", 97: "MoleBackUpper", 98: "BirthmarkLegs", 99: "StretchMarksFront",
  100: "StretchMarksBack", 101: "Saddle", 102: "Bridle", 103: "Reins", 104: "Blanket", 105: "SkinDetailHoofColor",
  106: "HairMane", 107: "HairTail", 108: "HairForelock", 109: "HairFeathers", 110: "Horn", 111: "TailBase",
  112: "BirthmarkOccult", 113: "TattooHead", 114: "Wings", 115: "HeadDeco", 116: "SkinSpecularity", 117: "BaseLayer"
};

function categoryOf(bodyType) {
  const b = Number(bodyType);
  return BT_CATEGORY[b] !== undefined ? BT_CATEGORY[b] : "其他";
}

// 大类 → CAS 面板菜单页 MenuItem 编号（仅留作调试参考）
// 新版过滤不再使用“菜单编号”：MenuItem 在不同 mode/section 下会重号
// （例如 32 既是帽子又是腮红），必须由面板按完整菜单状态判断当前页大类。
const CATEGORY_MENUITEMS = {
  "发型": [30],
  "头饰": [32, 38, 88],
  "上衣": [50],
  "下装": [70],
  "全身服装": [93],
  "鞋子": [71],
  "头部配饰": [33, 34],
  "身体配饰": [51, 52, 53, 55, 57, 75, 89],
  "眼镜": [35],
  "手套": [54],
  "袜子": [72, 73, 74],
  "妆容": [36, 40, 41, 42, 43, 44, 45],
  "眼睛": [8, 37],
  "胡须": [31],
  "皮肤": [5, 20, 21, 22, 23, 24, 94, 99, 205],
  "体毛": [95, 96, 97, 98],
  "纹身": [6],
  "其他": []
};

// 不再写入菜单编号，统一由 casCats 精确比对
function menuItemsOfCategories() {
  return [];
}

// 一组 item id → 去重后的大类（按固定顺序）
function categoriesOfIds(ids, bodyTypes) {
  const bt = bodyTypes || {};
  const set = new Set();
  (ids || []).forEach(id => {
    const c = bt[String(id)];
    if (c) set.add(c);
  });
  return CATEGORY_ORDER.filter(c => set.has(c));
}

module.exports = { CATEGORY_ORDER, BT_CATEGORY, BT_NAME, categoryOf, CATEGORY_MENUITEMS, menuItemsOfCategories, categoriesOfIds };

// 同一作者下同名子目录（例如两个 CAS-配饰 拆出同名 CAS-头部配饰）合并成一行，
// 面板与数据包必须用同一份行表，否则序号会错位、点作者组空白。
function mergeRows(rows) {
  const map = new Map();
  const out = [];
  for (const r of rows || []) {
    const k = String(r.author) + "\u0000" + String(r.sub);
    if (map.has(k)) {
      const p = map.get(k);
      if (r.ids) p.ids = [...new Set([...(p.ids || []), ...r.ids])];
      if (r.cats) p.cats = [...new Set([...(p.cats || []), ...r.cats])];
      if (r.fixedIds) p.fixedIds = [...new Set([...(p.fixedIds || []), ...r.fixedIds])];
      if (r.fixedCats) p.fixedCats = [...new Set([...(p.fixedCats || []), ...r.fixedCats])];
    } else {
      const c = Object.assign({}, r);
      if (r.ids) c.ids = [...r.ids];
      if (r.cats) c.cats = [...r.cats];
      if (r.fixedIds) c.fixedIds = [...r.fixedIds];
      if (r.fixedCats) c.fixedCats = [...r.fixedCats];
      map.set(k, c);
      out.push(c);
    }
  }
  out.forEach((r, i) => { r.idx = i; });
  return out;
}

module.exports.mergeRows = mergeRows;
