/* ==========================================================================
   Regional Anatomy Study Library - Introduction & Cross-Region Search Index
   Source: 01-绪论、上下肢浅层结构、股前内侧区-1.md (P1-P8, P11),
           01人B-下肢1-理论宽屏.md (P1-P10),
           4.腋区乳腺臂前区、肘前区.md (P3),
           5.前臂前区、腕及手.md (P3),
           Image_1797662162962_657.md
   ========================================================================== */
(function (global) {
  "use strict";

  if (typeof global.RA_REGISTER_SEARCH !== "function") return;

  global.RA_REGISTER_SEARCH([
    {
      id: "intro-dashboard",
      title: "学习进度总览与全库学习入口",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-dashboard",
      sectionType: "content",
      keywords: "进度 仪表盘 章节 已掌握 错题本 局部解剖学",
      excerpt: "统计各解剖区域已阅小节、词条掌握度、做题进度与错题数量。"
    },
    {
      id: "intro-regions",
      title: "六大解剖区域章节与专题模块导航",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-regions",
      sectionType: "content",
      keywords: "下肢 上肢 颈部 胸部 腹部 盆部与会阴 名词解释 实战题库",
      excerpt: "直达下肢、上肢、颈部、胸部、腹部、盆部与会阴六大章节，以及名词解释与全题型题库。"
    },
    {
      id: "intro-overview",
      title: "一、绪论与课程总览（人体解剖学A vs B、80学时与过程性评价）",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-intro-overview",
      sectionType: "content",
      keywords: "绪论 人体解剖学B 系统解剖学 层次 毗邻 血供 神经支配 淋巴引流 体表投影 过程性评价 32学时 48学时 实验室规则 大体老师",
      excerpt: "对比系统解剖学与局部解剖学五大核心学习内容，汇总80学时安排、过程性评价分值比例及解剖操作与伦理规范。"
    },
    {
      id: "intro-basic-layers",
      title: "二、人体基本结构层次（五层结构与骨纤维鞘/肌室模式）",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-basic-layers",
      sectionType: "content",
      keywords: "皮肤 浅筋膜 深筋膜 肌间隔 骨纤维鞘 肌室 血管神经鞘 浅层结构 深层结构",
      excerpt: "由浅入深五层结构：皮肤→浅筋膜→深筋膜→肌室（一群肌肉、一条神经、一组血管）→骨/体腔。"
    },
    {
      id: "intro-exam-outline",
      title: "三、课件所列考试大纲与跨区复习要点",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-exam-outline",
      sectionType: "content",
      keywords: "执业医师 考试大纲 胸壁 肌腱袖 肩袖 腋窝 肘窝 腕管 腱鞘 臂丛 锁骨上淋巴结 腋淋巴结 梨状肌 坐骨神经 踝管",
      excerpt: "汇总课件所列执业医师考试大纲条目及六大区域复习要点。"
    },
    {
      id: "intro-cross-region",
      title: "四、跨区核心解剖规律与对比导引",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-cross-region",
      sectionType: "content",
      keywords: "跨区对比 筋膜间隙交通 血管吻合网 三种疝 31重点专有名词",
      excerpt: "梳理跨区域筋膜间隙蔓延路径、动脉吻合网侧支代偿、重要三角管口定位与 31 个原表重点词分布。"
    },
    {
      id: "intro-fascial-paths",
      title: "跨区筋膜间隙与临床感染/积液/尿外渗蔓延路径",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-fascial-paths",
      sectionType: "content",
      keywords: "颈筋膜间隙 气管前间隙 咽后间隙 危险间隙 纵隔 腋鞘 斜角肌间隙 鱼际间隙 掌中间隙 Parona间隙 尿外渗 Colles筋膜 Scarpa筋膜",
      excerpt: "区分咽后间隙与危险间隙、鱼际间隙近端盲闭与掌中间隙经腕管通前臂，以及尿道损伤后的外渗范围。"
    },
    {
      id: "intro-arterial-nets",
      title: "全身核心血管吻合网与动脉结扎侧支代偿",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-arterial-nets",
      sectionType: "content",
      keywords: "臀部十字吻合 膝关节动脉网 肩胛动脉网 肘关节动脉网 腋动脉第3段 股深动脉",
      excerpt: "对比肩胛动脉网、肘关节动脉网、臀部十字吻合及膝关节动脉网的组成与侧支循环。"
    },
    {
      id: "intro-hernias-triangles",
      title: "核心三角、管口穿刺定位与腹外疝鉴别速查",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-hernias-triangles",
      sectionType: "content",
      keywords: "斜疝 直疝 股疝 股三角 NAVL 肋间血管神经 VAN 胸膜腔穿刺 Calot三角 胆囊三角 安全关键视野",
      excerpt: "汇总股三角NAVL排列、斜疝/直疝/股疝鉴别、肋间VAN穿刺双版本定位及胆囊三角境界与安全关键视野。"
    },
    {
      id: "intro-31-terms-map",
      title: "31个《人体解剖学B重点专有名词》跨区分布总览",
      regionId: "intro",
      regionTitle: "绪论与总览",
      url: "index.html",
      anchor: "sec-31-terms-map",
      sectionType: "content",
      keywords: "重点专有名词 31词 中英对照 原表重点词 下肢10 上肢11 颈部2 胸部1 腹部5 盆部与会阴2",
      excerpt: "按六大区域统计原表 31 个中英文重点专有名词分布。"
    }
  ]);
})(window);
