const MEDIA_REVISION = "20261027-white-covers";
const VALUE_MACHINE_COVER_REVISION = "bb51a916";
const VIVID_PLATFORM_URL = "https://community-memory-prototype.vercel.app/";
const media = (src) =>
  src && src.startsWith("assets/")
    ? `${src}?v=${src.startsWith("assets/projects/value-machine/cover/") ? VALUE_MACHINE_COVER_REVISION : MEDIA_REVISION.slice(0, 8)}`
    : src;
const mediaVariant = (src, width) =>
  media(src.replace(/\.(webp|jpe?g)$/i, `-${width}.$1`));
const responsiveSet = (src) =>
  `${mediaVariant(src, 480)} 480w, ${mediaVariant(src, 960)} 960w, ${media(src)} 2000w`;
const mobileCoverSource = (src) =>
  window.matchMedia("(max-width: 760px)").matches && /\/cover\/cover\.(webp|jpe?g)$/i.test(src)
    ? src.replace(/cover\.(webp|jpe?g)$/i, "cover-mobile.$1")
    : src;
const shouldPreloadAdjacent = () => {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return (
    !window.matchMedia("(max-width: 760px)").matches &&
    !connection?.saveData &&
    !["slow-2g", "2g", "3g"].includes(connection?.effectiveType)
  );
};
const setResponsiveImage = (img, src, sizes = "(max-width: 760px) 100vw, 80vw") => {
  img.removeAttribute("data-src");
  img.src = media(src);
  img.srcset = responsiveSet(src);
  img.sizes = sizes;
  img.decoding = "async";
};
const responsivePreloads = new Map();
const preloadResponsiveImage = (src, sizes = "(max-width: 760px) 100vw, 80vw") => {
  const selectedSource = mobileCoverSource(src);
  const key = `${selectedSource}|${sizes}`;
  if (responsivePreloads.has(key)) return responsivePreloads.get(key);
  const request = new Promise((resolve) => {
    const probe = new Image();
    let settled = false;
    let usingLocal = false;
    const finish = async () => {
      if (settled) return;
      settled = true;
      try { await probe.decode(); } catch (_) {}
      resolve({ usingLocal, resolvedSrc: usingLocal ? selectedSource : src });
    };
    const useLocal = () => {
      if (settled || usingLocal) return;
      usingLocal = true;
      probe.removeAttribute("srcset");
      probe.src = selectedSource;
    };
    probe.onload = finish;
    probe.onerror = useLocal;
    if (selectedSource !== src) {
      usingLocal = true;
      probe.fetchPriority = "high";
      probe.onerror = () => {
        probe.onerror = finish;
        probe.src = media(src);
      };
      probe.src = media(selectedSource);
      window.setTimeout(finish, 10000);
      return;
    }
    probe.sizes = sizes;
    probe.srcset = responsiveSet(src);
    probe.src = media(src);
    window.setTimeout(useLocal, 4500);
    window.setTimeout(finish, 10000);
  });
  responsivePreloads.set(key, request);
  return request;
};
const swapResponsiveImage = async (img, src, sizes) => {
  const token = String((Number(img.dataset.swapToken) || 0) + 1);
  img.dataset.swapToken = token;
  img.classList.add("media-switching");
  const { usingLocal, resolvedSrc } = await preloadResponsiveImage(src, sizes);
  if (img.dataset.swapToken !== token) return false;
  if (usingLocal) {
    img.removeAttribute("srcset");
    img.sizes = sizes;
    img.src = media(resolvedSrc || src);
  } else {
    setResponsiveImage(img, src, sizes);
  }
  try { await img.decode(); } catch (_) {}
  img.classList.remove("media-switching");
  return true;
};
const imagePath = (src) => {
  if (!src) return "";
  if (src.startsWith("assets/")) return src.split("?")[0];
  return "";
};
const configureImage = (img) => {
  const path = imagePath(img.getAttribute("src") || img.dataset.src);
  if (!path) return;
  if (!img.dataset.mediaFallback) {
    img.dataset.mediaFallback = "ready";
    img.addEventListener("error", () => {
      if (img.dataset.mediaFallback === "used") return;
      img.dataset.mediaFallback = "used";
      img.removeAttribute("srcset");
      img.src = path;
    });
  }
  if (img.dataset.src) {
    img.decoding = "async";
    img.loading = "lazy";
    return;
  }
  const isThumbnail = /-thumb\.(webp|jpe?g)$/i.test(path);
  if (!isThumbnail) {
    img.srcset = responsiveSet(path);
    if (!img.sizes)
      img.sizes = img.dataset.sizes || "(max-width: 760px) 100vw, 80vw";
  }
  if (img.getAttribute("src") !== media(path)) img.src = media(path);
  img.decoding = "async";
  if (!img.loading && img.fetchPriority !== "high") img.loading = "lazy";
};
const revealDeferredImage = (entry, observer) => {
  if (!entry.isIntersecting) return;
  const img = entry.target;
  const path = imagePath(img.dataset.src);
  img.src = media(path);
  img.removeAttribute("data-src");
  configureImage(img);
  observer.unobserve(img);
};
const deferredMediaObserver = new IntersectionObserver(
  (entries, observer) =>
    entries.forEach((entry) => revealDeferredImage(entry, observer)),
  { rootMargin: "600px 0px" },
);
const detailMediaObserver = new IntersectionObserver(
  (entries, observer) =>
    entries.forEach((entry) => revealDeferredImage(entry, observer)),
  { root: document.querySelector("#project-note"), rootMargin: "600px 0px" },
);
const registerMedia = (root = document) => {
  root.querySelectorAll("img[data-src]").forEach((img) => {
    configureImage(img);
    if (img.closest('[aria-hidden="true"]')) return;
    (img.closest("#project-note") ? detailMediaObserver : deferredMediaObserver).observe(img);
  });
  root.querySelectorAll("img[src]").forEach(configureImage);
};

const hydratePaperReader = (reader) => {
  if (!reader || reader.dataset.readerReady) return;
  reader.dataset.readerReady = "true";
  const loadNearbyPages = () => {
    const threshold = reader.scrollTop + reader.clientHeight * 2.5;
    reader.querySelectorAll("img[data-paper-src]").forEach((img) => {
      if (img.offsetTop > threshold) return;
      img.src = img.dataset.paperSrc;
      img.removeAttribute("data-paper-src");
    });
  };
  reader.addEventListener("scroll", loadNearbyPages, { passive: true });
  loadNearbyPages();
};
new MutationObserver((mutations) => {
  mutations.forEach((mutation) =>
    mutation.addedNodes.forEach((node) => {
      if (node.nodeType !== 1) return;
      if (node.matches?.("img")) configureImage(node);
      registerMedia(node);
    }),
  );
}).observe(document.documentElement, { childList: true, subtree: true });
registerMedia();

const projects = [
  {
    title: "PoopSlaves",
    role: "Speculative VR system.",
    medium: "VR · interaction · research",
    image: "assets/projects/poopslaves/cover/cover.webp",
    copy: "A rule-based virtual economy where bodily waste becomes scarce, governable value. The work makes unequal extraction tangible through constrained agency.",
  },
  {
    title: "Plantiever’s Illusion",
    role: "Moving-image installation.",
    medium: "film · installation · cultural symbols",
    image: "assets/projects/plantievers-illusion/cover/cover.webp",
    copy: "A moving-image installation that keeps auspicious symbols recognisable while changing the conditions under which they are seen, felt and interpreted.",
  },
  {
    title: "The Forbidden Hue",
    role: "Heritage through virtual play.",
    medium: "VR game · heritage · narrative",
    image: "assets/projects/forbidden-hue/cover/cover.webp",
    copy: "How does immersive interaction shape users’ understanding of historical authenticity, cultural identity and narrative power?",
  },
  {
    title: "Value Machine",
    role: "Participatory art-market critique.",
    medium: "participatory installation · authorship · institutional framing",
    image: "assets/projects/value-machine/cover/cover.webp",
    copy: "Visitors feed a fictional artist-machine, generate images and participate in their valuation, exposing how reputation manufactures artistic worth.",
  },
  {
    title: "Fetorium",
    role: "Perceiving smell without physical odor.",
    medium: "interactive installation · experimental media art",
    image: "assets/projects/fetorium/cover/cover.webp",
    copy: "An odorless interactive installation that turns facial reactions to odor-associated imagery into the expansion and turbulence of a digital Odor Seed.",
  },
  {
    title: "Plated Fantasies",
    role: "Reframing food perception through multisensory interaction.",
    medium: "sensory interaction · perception · interactive installation",
    image: "assets/projects/plated-fantasies/cover/cover.webp",
    copy: "A tactile food interface that uses sound and moving image to make learned cultural and media associations visible again.",
  },
  {
    title: "Closet X",
    role: "AI wardrobe interface.",
    medium: "UX · AI recognition · virtual try-on",
    image: "assets/projects/closet-x/cover/cover.jpg",
    copy: "A wardrobe-management system connecting garment recognition, personal styling, sustainable use and virtual dressing.",
  },
  {
    title: "Navigating the Past",
    role: "Urban memory in augmented reality.",
    medium: "AR · heritage · urban experience",
    image: "assets/projects/navigating-the-past/cover/cover.webp",
    copy: "A multi-layered navigation experience reconnecting Harbin’s historic streets with archival stories, spatial memory and contemporary movement.",
  },
  {
    title: "Feeding Fear / PEEEP",
    role: "Experimental moving image.",
    medium: "video art · social psychology",
    image: "assets/projects/feeding-fear/cover/cover.webp",
    copy: "A visual investigation of how fear is repeatedly fed by institutions, environments and the social circulation of suspicion.",
  },
  {
    title: "Drown in Algae",
    role: "Ecological witnessing.",
    medium: "bio-art · coastal ecology · installation",
    image: "assets/projects/drown-in-algae/cover/cover.jpg",
    copy: "Drown in Algae explores how living interfaces and feedback mechanisms can make invisible pollution, ecological remediation, and their environmental value perceptible, intelligible, and participatory.",
  },
  {
    title: "VIVID",
    role: "An AI-assisted platform for revisiting community memories.",
    medium: "human–AI interaction · place-based memory · participatory design",
    image: "assets/projects/vivid-cover-20261105.png",
    copy: "A generative-AI-assisted platform through which residents revisit, correct, and discuss place-based community memories.",
  },
  {
    title: "COSMIC 1001",
    role: "Interactive art on speculative space futures.",
    medium: "Interactive art · generative AI · space exploration",
    image: "https://i.vimeocdn.com/video/2149399419-a3c01a47a884bc07ce197fe8d32d7716fec0e6e88900ed11ff468c396e761ed8-d_295x166",
    copy: "An interactive installation that turns the history of space exploration into a speculative news experience. I joined the project while travelling in Australia and later participated in its Interactive Art exhibition at ACM Multimedia 2026 in Rio de Janeiro.",
  },
];
const projectThumbnail = (src) =>
  src === "assets/projects/community-feedback-vibe-coding/cover/cover.webp"
    ? media(src)
    : media(
    src.includes("/gallery/")
      ? src.replace(/\.(webp|jpe?g)$/i, "-480.$1")
      : src.replace(/\.(webp|jpe?g)$/i, "-thumb.$1"),
  );
const caseCn = [
  "一个把排泄物设为稀缺货币的推想式 VR 系统，让权力、价值与身体控制变得可感。",
  "以动态影像和空间装置重组传统吉祥符号，在熟悉与陌生之间激活文化记忆。",
  "沉浸式交互如何塑造用户对历史真实性、文化身份与叙事权力的理解？",
  "邀请观众参与艺术生产与定价，揭示声誉如何制造价值。",
  "一个没有真实气味的交互装置，将观众面对气味关联影像时的面部反应转化为数字 Odor Seed 的膨胀与躁动。",
  "将食物转化为触觉界面，通过声音与动态影像让习惯性的文化和媒体联想重新变得可见。",
  "连接衣物识别、个人造型、虚拟试穿与可持续管理的智能衣橱。",
  "用增强现实与分层导航连接哈尔滨历史街区、档案故事与当代行走。",
  "研究恐惧如何被环境、制度与社会传播持续喂养的实验影像。",
  "Drown in Algae 探索如何通过生命界面与反馈机制，让不可见的污染、生态修复及其环境价值变得可感知、可理解、可参与。",
  "一个支持居民重新讲述、修正并讨论社区空间记忆的生成式 AI 交互平台。",
  "一件将太空探索史转化为未来新闻体验的互动装置。我在澳洲旅行期间偶然加入项目，之后参与作品在巴西里约热内卢 ACM Multimedia 2026 的 Interactive Art 艺术展。",
];
const projectTags = [
  ["Critical Design", "VR", "Speculative"],
  ["Culture", "Moving Image", "Installation"],
  ["Cultural Heritage", "VR", "Narrative"],
  ["Art & Value", "Installation", "Participation"],
  ["Interactive Installation", "MediaPipe", "Perception"],
  ["Sensory Interaction", "Arduino", "TouchDesigner"],
  ["Product Design", "AI", "UX"],
  ["Cultural Heritage", "AR", "Architecture"],
  ["Moving Image", "Social Psychology"],
  ["Ecology", "Bio-art", "Installation"],
  ["Human–AI Interaction", "Community Memory", "Platform"],
  ["Interactive Art", "Generative AI", "Space Exploration"],
];
const projectVideos = [
  [
    {
      id: "-NzMnuMocVc",
      title: "PoopSlaves — Main Film",
      label: "Main film / 主片",
    },
    {
      id: "4yT4qBsznL8",
      title: "PoopSlaves — Final Interactive Outcome",
      label: "Interactive outcome / 交互成果",
    },
    {
      id: "fpVo-T5GLMI",
      title: "PoopSlaves — CAVE Dome Showcase",
      label: "CAVE dome showcase / 穹顶展示",
    },
  ],
  [
    {
      id: "IBD6i4xdrcI",
      title: "Final Video Installation: Plantiever’s Illusion",
      label: "Installation film / 装置影像",
    },
    {
      id: "My_lItiLHj4",
      title: "Plantiever’s Illusion — 3 minute version",
      label: "3-minute version / 3分钟版",
    },
    {
      id: "gG6JZPkrJ_g",
      title: "Plantiever’s Illusion — 5 minute version",
      label: "5-minute version / 5分钟版",
    },
  ],
  [],
  [
    {
      id: "tD2CHMm-ljE",
      title: "The Value Machine",
      label: "Installation demonstration / 装置演示",
    },
  ],
  [{ id: "fRwI4zcNDsA", title: "Fetorium 8K", label: "Final film / 最终影像" }],
  [
    {
      id: "fV_Jrce0Wlg",
      title: "Plated Fantasies",
      label: "Interactive installation / 互动装置",
    },
  ],
  [{ id: "7PBkRF7aY6c", title: "Closet X", label: "System film / 系统展示" }],
  [],
  [{ id: "bo7ichlhwmQ", title: "Feeding Fear", label: "Full film / 完整影像" }],
  [],
  [],
  [],
];
const publications = {
  0: {
    title:
      "Excremental Economy: A Rule-Based Speculative System for Staging Bodily Commodification and Unequal Value Extraction",
    meta: "Y. Chen, R. Du, G. Li · Creativity and Cognition 2026 · pp. 1622–1626",
    url: "https://scholar.google.com/citations?view_op=view_citation&hl=en&user=yYgrzP8AAAAJ&citation_for_view=yYgrzP8AAAAJ:u-x6o8ySG0sC",
  },
  1: {
    title:
      "Unsettling the Auspicious Pine: A Digitally Mediated Moving-Image Installation for Reflective Reinterpretation",
    meta: "Y. Chen, M. Guo · Creativity and Cognition 2026 · pp. 1616–1621",
    url: "https://scholar.google.com/citations?view_op=view_citation&hl=en&user=yYgrzP8AAAAJ&citation_for_view=yYgrzP8AAAAJ:u5HHmVD_uO8C",
  },
};
const poopPortfolioSeries = [
  "assets/projects/poopslaves/portfolio/spread-01.webp",
  "assets/projects/poopslaves/portfolio/spread-02.webp",
  "assets/projects/poopslaves/portfolio/spread-03.webp",
  "assets/projects/poopslaves/portfolio/spread-04.webp",
  "assets/projects/poopslaves/portfolio/spread-05.webp",
  "assets/projects/poopslaves/portfolio/spread-06.webp",
];
const plantieverPortfolioSeries = [
  "assets/projects/plantievers-illusion/portfolio/spread-01.webp",
  "assets/projects/plantievers-illusion/portfolio/spread-02.webp",
  "assets/projects/plantievers-illusion/portfolio/spread-03.webp",
  "assets/projects/plantievers-illusion/portfolio/spread-04.webp",
];
const plantieverOutcomeGallery = [
  "assets/projects/plantievers-illusion/gallery/outcome-01.webp",
  "assets/projects/plantievers-illusion/gallery/outcome-02.webp",
  "assets/projects/plantievers-illusion/gallery/outcome-03.webp",
  "assets/projects/plantievers-illusion/gallery/outcome-04.webp",
  "assets/projects/plantievers-illusion/gallery/outcome-05.webp",
  "assets/projects/plantievers-illusion/gallery/outcome-07.webp",
  "assets/projects/plantievers-illusion/gallery/outcome-08.webp",
  "assets/projects/plantievers-illusion/gallery/outcome-09.webp",
];
const valueMachineOutcomeGallery = [
  "assets/projects/value-machine/gallery/outcome-01.webp",
  "assets/projects/value-machine/gallery/outcome-02.webp",
  "assets/projects/value-machine/gallery/outcome-03.webp",
  "assets/projects/value-machine/gallery/outcome-04.webp",
  "assets/projects/value-machine/gallery/outcome-05.webp",
  "assets/projects/value-machine/gallery/outcome-06.webp",
  "assets/projects/value-machine/gallery/outcome-07.webp",
];
const valueMachinePortfolioSeries = [
  "assets/projects/value-machine/portfolio/spread-01.webp",
  "assets/projects/value-machine/portfolio/spread-02.webp",
  "assets/projects/value-machine/portfolio/spread-03.webp",
  "assets/projects/value-machine/portfolio/spread-04.webp",
  "assets/projects/value-machine/portfolio/spread-05.webp",
];
const fetoriumPortfolioSeries = [
  "assets/projects/fetorium/portfolio/spread-01.webp",
  "assets/projects/fetorium/portfolio/spread-02.webp",
  "assets/projects/fetorium/portfolio/spread-03.webp",
  "assets/projects/fetorium/portfolio/spread-04.webp",
  "assets/projects/fetorium/portfolio/spread-05.webp",
];
const platedFantasiesPortfolioSeries = [
  "assets/projects/plated-fantasies/portfolio/spread-01.webp",
  "assets/projects/plated-fantasies/portfolio/spread-02.webp",
  "assets/projects/plated-fantasies/portfolio/spread-03.webp",
  "assets/projects/plated-fantasies/portfolio/spread-04.webp",
];
const portfolioSeries = {
  PoopSlaves: poopPortfolioSeries,
  "Plantiever’s Illusion": plantieverPortfolioSeries,
  "Value Machine": valueMachinePortfolioSeries,
  Fetorium: fetoriumPortfolioSeries,
  "Plated Fantasies": platedFantasiesPortfolioSeries,
};
// Keep every project's parallel content aligned with the curated portfolio order.
const displayOrder = [11, 10, 0, 3, 9, 1, 4, 5, 6, 7, 8, 2];
const reorder = (items) => displayOrder.map((index) => items[index]);
projects.splice(0, projects.length, ...reorder(projects));
caseCn.splice(0, caseCn.length, ...reorder(caseCn));
projectTags.splice(0, projectTags.length, ...reorder(projectTags));
const originalVideos = [...projectVideos];
projectVideos.splice(0, projectVideos.length, ...reorder(originalVideos));
const originalPublications = { ...publications };
Object.keys(publications).forEach((key) => delete publications[key]);
displayOrder.forEach((originalIndex, newIndex) => {
  if (originalPublications[originalIndex])
    publications[newIndex] = originalPublications[originalIndex];
});
const paperProjects = [
  {
    title: "Community Feedback in Vibe Coding",
    role: "Community feedback in AI-mediated iteration.",
    medium: "HCI · vibe coding · community feedback",
    image: "assets/projects/community-feedback-vibe-coding/cover/cover.webp",
    copy: "CoVibe investigates how community feedback can enter AI-mediated application iteration through bounded selection, revision, and version history.",
    paperTitle: "How Community Feedback Affects Vibe Coding Creative Processes",
    paperPdf: "assets/projects/community-feedback-vibe-coding/paper/manuscript.pdf",
    paperInlineImage: "assets/projects/community-feedback-vibe-coding/paper/workflow.png",
    detailImages: [
      "assets/projects/community-feedback-vibe-coding/gallery/research-finding.webp",
      "assets/projects/community-feedback-vibe-coding/gallery/comment-synthesis.webp",
    ],
    paperPagePrefix: "assets/projects/community-feedback-vibe-coding/paper/pages/page-",
    paperPageCount: 35,
    paperLabel: "Research manuscript / 研究手稿",
    paperAuthors: "R. Shi, T. Zhu, Y. Chen, F. Zhang, Q. Wu, H. Li",
    paperStatus: "Research manuscript / 研究手稿",
    paperContribution: "An empirical and design account of collaborative vibe coding: formative design challenges, the CoVibe feedback-to-revision workflow, and an account of how comments and executable versions shape participation.",
    paperContributionCn: "协作式氛围编程的经验与设计研究：形成性设计挑战、CoVibe 反馈到修订工作流，以及评论和可执行版本如何组织参与的经验解释。",
    paperLimitations: "The deployment lasted approximately eight days with two revision rounds. Participation varied, the implementation used a specific AI model, and participants were recruited rather than naturally adopting the platform. The findings describe this bounded setting and do not establish long-term community outcomes.",
    paperLimitationsCn: "部署约持续 8 天且只有两轮修订；参与程度存在差异，系统使用特定 AI 模型，参与者通过招募加入。结论适用于这一有限研究情境，不能据此确定长期社区效果。",
    paperMethods: "25 formative interviews informed CoVibe: a platform connecting community comments, bounded feedback selection, AI-mediated revision, and version provenance. An approximately eight-day deployment with 30 participants covered two revision rounds (V0–V1–V2). The analysis combined 253 community contributions, 60 version transitions, platform activity, selection and provenance records, and post-study interviews.",
    paperMethodsCn: "25 人形成性访谈为 CoVibe 的设计提供依据；平台连接社区评论、有限反馈筛选、AI 辅助修订与版本溯源。随后开展约 8 天、30 人参与的部署研究，覆盖 V0–V1–V2 两轮修订，综合分析 253 条社区贡献、60 次版本转换、平台活动、筛选与溯源记录及研究后访谈。",
    paperQuestion: "<strong>RQ1.</strong> How can we understand and design for vibe coders’ collaborative work?<br><strong>RQ2.</strong> How do vibe coders work together creatively in a collaborative platform?",
    paperQuestionCn: "<strong>RQ1.</strong> 我们如何理解氛围编程者的协作工作，并为此进行设计？<br><strong>RQ2.</strong> 氛围编程者如何在协作平台中共同开展创造性工作？",
    paperFindings: "Creators negotiated when an application was ready for participation and what remained open to change. Comments retained social and evaluative meaning even when they became revision sources. Selection bounded which contributions were materialized, but unselected comments could still influence creators. Runnable revisions made one interpretation of feedback inspectable, revealing unexpected consequences and clarifying authorial boundaries.",
    paperFindingsCn: "创作者协商应用何时适合他人参与，以及哪些部分可以改变；评论即使成为修订来源，仍保留社交与评价意义。筛选限定了哪些贡献会被实现，但未被选中的评论仍可能影响创作者。可运行的新版本使反馈的一种具体诠释可被检验，并揭示意外后果与作者希望保留的边界。",
  },
  {
    title: "Sketches as Previews",
    role: "Storyboard-style visual previews for video.",
    medium: "HCI · visual representation · video previews",
    image: "assets/projects/sketches-as-previews/cover/cover.webp",
    copy: "A study of how people compress moving video into four-panel storyboard previews, and how peer evaluation helps them revise visual representations for clarity, meaning, and distinctiveness.",
    paperTitle: "Sketches as Previews: How Humans Sketch Visual Representations for Videos",
    paperPdf: "assets/projects/sketches-as-previews/paper/manuscript.pdf",
    paperPagePrefix: "assets/projects/sketches-as-previews/paper/pages/page-",
    paperPageCount: 30,
    paperLabel: "Research manuscript / 研究手稿",
    paperAuthors: "J. Huang, Y. Chen, S. Sun, R. Yu, RAY LC",
    paperStatus: "Research manuscript / 研究手稿",
    paperContribution: "An account of visual video captioning as strategic compression, showing how people combine visual and textual channels and use peer misreadings to repair representations. The study informs human-feedback-in-the-loop preview design.",
    paperContributionCn: "将视觉视频描述理解为策略性压缩：解释人们如何组合图像与文字通道，并利用同伴误读修正表征，为人在反馈回路中的视频预览设计提供依据。",
    paperLimitations: "Findings are relative to four-panel sketches, curated film excerpts, and a four-candidate identification task. Evaluators shared the task context; recognition in an open collection or by unfamiliar viewers may differ. Reported code frequencies describe this corpus rather than a population.",
    paperLimitationsCn: "结果受四格草图、筛选后的电影片段与四选一识别任务约束；评估者共享任务背景，在开放视频集合或陌生观众中的识别效果可能不同。编码频率仅描述本研究语料，不能视为总体估计。",
    paperMethods: "42 participants took part in 14 three-person sessions using MovieDraw. Each participant watched a 45-second film clip, marked intended moments on a timeline, and drew a four-panel preview. Peers identified the source from four candidate clips, after which sketchers revised their work. Analysis examined sketches, revisions, and replay-cued interviews, comparing original and revised representations.",
    paperMethodsCn: "42 名参与者通过 MovieDraw 参加 14 场三人研究。每人观看 45 秒电影片段，在时间轴标注拟表现的时刻，并绘制四格预览；同伴从四个候选片段中识别来源，绘制者再根据评估修订。研究分析草图、修改过程与回放辅助访谈，并比较修改前后的表征。",
    paperQuestion: "<strong>RQ1.</strong> How do people create meaningful visual representations of videos for the purposes of captioning?<br><strong>RQ2.</strong> How do people improve these visual representations given peer feedback?",
    paperQuestionCn: "<strong>RQ1.</strong> 人们如何为视频描述创建有意义的视觉表征？<br><strong>RQ2.</strong> 人们如何在获得同伴反馈后改进这些视觉表征？",
    paperFindings: "Participants combined colour, salience, mood shading, arrows, motion lines, labels, speech bubbles, designed typography, and deliberate omission. Peer evaluation revealed which visual conventions remained legible and which required revision.",
    paperFindingsCn: "参与者综合使用色彩、视觉显著性、氛围明暗、箭头、运动线、文字标签、对话框、设计字体与主动省略。同伴评估进一步揭示哪些视觉惯例能够被准确理解，哪些需要重新修订。",
  },
];
Object.keys(publications).filter(key => Number(key) >= 1).sort((a, b) => b - a).forEach((key) => {
  publications[Number(key) + paperProjects.length] = publications[key];
  delete publications[key];
});
projects.splice(1, 0, ...paperProjects);
caseCn.splice(1, 0,
  "CoVibe 研究社区反馈如何通过受约束的筛选、AI 辅助修订与版本历史进入应用迭代过程。",
  "一项研究人们如何把动态视频压缩为四格故事板预览，以及同伴评估如何帮助创作者提升视觉表征的清晰度、意义与辨识度。",
);
projectTags.splice(1, 0,["Human–AI Interaction", "Vibe Coding", "Community Feedback"], ["HCI", "Video", "Visual Communication"]);
projectVideos.splice(1, 0, [], []);
Object.keys(publications).filter(key => Number(key) >= 1).sort((a, b) => b - a).forEach((key) => {
  publications[Number(key) + 1] = publications[key];
  delete publications[key];
});
projects.splice(1, 0, {
  title: "From Picking Up to Opening Up",
  role: "Telephone-based AI interaction for student emotional expression.",
  medium: "HCI · conversational AI · emotional expression",
  image: "assets/projects/vivid-cover-20261105.png",
  copy: "The paper proposal was accepted for presentation at HCII 2027 and for publication in the Springer conference proceedings, subject to camera-ready submission and conference registration. The study explores how telephone-based AI interaction can support students in expressing emotions.",
});
caseCn.splice(1, 0, "论文研究电话式 AI 交互如何支持学生表达情绪。稿件已获 HCII 2027 接收，将作会议报告并发表于 Springer 会议论文集。你是论文作者之一。 ");
projectTags.splice(1, 0, ["HCI", "Conversational AI", "Emotional Expression"]);
projectVideos.splice(1, 0, []);
const projectYears = {
  "Community Feedback in Vibe Coding": 2027,
  "Sketches as Previews": 2027,
  "From Picking Up to Opening Up": 2027,
  "COSMIC 1001": 2026,
  VIVID: 2026,
  PoopSlaves: 2025,
  "Value Machine": 2025,
  "Drown in Algae": 2025,
  "Plantiever’s Illusion": 2024,
  Fetorium: 2024,
  "Plated Fantasies": 2024,
  "Closet X": 2024,
  "Navigating the Past": 2024,
  "Feeding Fear / PEEEP": 2023,
  "The Forbidden Hue": 2023,
};
projects.forEach((project) => (project.year = projectYears[project.title]));
let current = 0,
  locked = false,
  currentView = "home";
let overlayOpener = null;
let categoryOrigin = null;
let detailOriginPanel = null;
let noteNavLocked = false;
let suppressNextRouteRestore = false;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const image = document.querySelector("#active-image"),
  title = document.querySelector("#active-title"),
  role = document.querySelector("#active-role"),
  num = document.querySelector("#active-no"),
  medium = document.querySelector("#active-medium"),
  activeTags = document.querySelector("#active-tags"),
  dots = document.querySelector("#dots"),
  list = document.querySelector("#project-list"),
  home = document.querySelector("#home"),
  work = document.querySelector("#work"),
  mosaic = document.querySelector("#portrait-mosaic");
const portraitImage = mosaic.querySelector(".portrait-base");
const portraitSwitch = document.querySelector("#portrait-switch");
let coastalPortrait = false;
portraitSwitch.onclick = async () => {
  coastalPortrait = !coastalPortrait;
  mosaic.classList.add("is-switching");
  portraitImage.src = coastalPortrait ? "assets/site/home/portrait-coast.jpg" : "assets/site/home/portrait-bus.webp";
  portraitImage.srcset = coastalPortrait
    ? "assets/site/home/portrait-coast-480.jpg 480w, assets/site/home/portrait-coast-960.jpg 960w, assets/site/home/portrait-coast.jpg 2000w"
    : "assets/site/home/portrait-bus-480.webp 480w, assets/site/home/portrait-bus-960.webp 960w, assets/site/home/portrait-bus.webp 2000w";
  portraitImage.alt = coastalPortrait ? "Yutong Chen on the coast" : "Yutong Chen sitting by the window on a bus";
  portraitSwitch.textContent = coastalPortrait ? "02 / 02" : "01 / 02";
  portraitSwitch.setAttribute("aria-label", coastalPortrait ? "Show bus portrait" : "Show coastal portrait");
  await portraitImage.decode().catch(() => {});
  mosaic.classList.remove("is-switching");
};
const setLayerState = (element, isActive) => {
  element.inert = !isActive;
  element.setAttribute("aria-hidden", String(!isActive));
};
const syncInteractiveState = () => {
  const openPanel = document.querySelector(".panel.open");
  const noteOpen = note?.classList.contains("open");
  const overlayOpen = Boolean(openPanel || noteOpen);
  setLayerState(home, currentView === "home" && !overlayOpen);
  setLayerState(work, currentView === "work" && !overlayOpen);
  document.querySelectorAll(".panel").forEach((panel) =>
    setLayerState(panel, panel === openPanel && !noteOpen),
  );
  if (note) setLayerState(note, noteOpen);
};
function enterWork(instant = false) {
  if (currentView === "work") return;
  currentView = "work";
  closePanels(false);
  // Returning from the landing page must always start from the first curated work.
  // Resetting the transition guard also prevents a cached/missed image load from
  // leaving the previous project (for example Value Machine) on screen.
  locked = false;
  show(0, true);
  if (instant) document.querySelector(".site-shell").classList.add("instant-work");
  home.classList.add("exit");
  work.classList.add("active");
  work.setAttribute("aria-hidden", "false");
  syncInteractiveState();
}
function returnHome() {
  currentView = "home";
  if (note.classList.contains("open")) closeNote(false, false);
  closePanels(false);
  clearProjectRoute();
  document.querySelector(".site-shell").classList.remove("instant-work");
  home.classList.remove("exit");
  work.classList.remove("active");
  work.setAttribute("aria-hidden", "true");
  syncInteractiveState();
}
const openWorkIndex = () => {
  enterWork(true);
  document.querySelector('[data-open="index"]').click();
};
document.querySelector("#enter-work").onclick = openWorkIndex;
document.querySelector('[data-home-panel="about"]').onclick = () =>
  document.querySelector('[data-open="about"]').click();
document.querySelector("#home-work").onclick = openWorkIndex;
document.querySelector("#back-home").onclick = returnHome;
projects.forEach((p, i) => {
  const dot = document.createElement("button");
  dot.setAttribute("aria-label", `Open ${p.title}`);
  dot.onclick = () => show(i);
  dots.append(dot);
  const item = document.createElement("button");
  item.className = "project-item";
  item.innerHTML = `<div class="project-preview"><img data-src="${projectThumbnail(p.image)}" alt="${p.title} project cover" loading="lazy" decoding="async"><div class="project-hover-copy" aria-hidden="true"><b>${p.role}</b><p>${p.copy}</p></div></div><span>${p.year} · ${String(i + 1).padStart(2, "0")} / ${String(projects.length).padStart(2, "0")}</span><strong>${p.title}</strong>`;
  item.onclick = () => {
    detailOriginPanel = { name: "index", scrollTop: item.closest(".panel").scrollTop };
    show(i, true);
    closePanels(false);
    openNote();
  };
  list.append(item);
});
let returnCategory = null;
function tagButtons(index, target) {
  target.innerHTML = projectTags[index]
    .map(
      (tag) => `<button class="tag-button" data-tag="${tag}">${tag}</button>`,
    )
    .join("");
  target.querySelectorAll("[data-tag]").forEach(
    (button) =>
      (button.onclick = (e) => {
        e.stopPropagation();
        overlayOpener = e.currentTarget;
        openCategory(button.dataset.tag);
      }),
  );
}
function openCategory(tag) {
  categoryOrigin = note.classList.contains("open")
    ? { project: current, scrollTop: note.scrollTop }
    : null;
  closeNote(false, false);
  closePanels(false);
  returnCategory = tag;
  const panel = document.querySelector("#category-panel"),
    gallery = document.querySelector("#category-list");
  document.querySelector("#category-title").textContent =
    `${tag} Gallery / ${tag}`;
  document.querySelector("#category-lead").textContent =
    `Projects connected through ${tag}. Browse the archive, then open any full project without losing this collection.`;
  gallery.innerHTML = "";
  projects.forEach((p, i) => {
    if (!projectTags[i].includes(tag)) return;
    const item = document.createElement("button");
    item.className = "project-item";
    item.innerHTML = `<div class="project-preview"><img data-src="${projectThumbnail(p.image)}" alt="${p.title} project cover" loading="lazy" decoding="async"><div class="project-hover-copy" aria-hidden="true"><b>${p.role}</b><p>${p.copy}</p></div></div><span>${p.year} · ${String(i + 1).padStart(2, "0")} / ${String(projects.length).padStart(2, "0")}</span><strong>${p.title}</strong><em>${projectTags[i].join(" · ")}</em>`;
    item.onclick = () => {
      detailOriginPanel = null;
      show(i, true);
      closePanels(false);
      openNote();
    };
    gallery.append(item);
  });
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  syncInteractiveState();
  registerMedia(panel);
  panel.querySelector("[data-close], #close-category")?.focus();
}
document.querySelector("#close-category").onclick = () => {
  returnCategory = null;
  const origin = categoryOrigin;
  categoryOrigin = null;
  closePanels(false);
  if (origin) {
    show(origin.project, true);
    openNote(false);
    note.scrollTop = origin.scrollTop;
  } else if (overlayOpener?.isConnected && !overlayOpener.closest("[inert]")) {
    overlayOpener.focus();
  }
};
tagButtons(0, activeTags);
let showSequence = 0;
function show(index, instant = false) {
  if (locked) return;
  locked = true;
  const sequence = ++showSequence;
  current = (index + projects.length) % projects.length;
  const p = projects[current];
  const render = () => {
    title.textContent = p.title;
    role.textContent = p.role;
    num.textContent = `${String(current + 1).padStart(2, "0")} / ${String(projects.length).padStart(2, "0")}`;
    medium.textContent = p.medium;
    document.querySelector(".project-link span").textContent = p.title === "VIVID" ? "Platform" : "Selected project";
    document.querySelector("#read-project").textContent = p.title === "VIVID" ? "Open platform ↗" : "View project →";
    document.querySelector("#read-project").href = p.title === "VIVID" ? VIVID_PLATFORM_URL : "#project";
    tagButtons(current, activeTags);
    document.querySelectorAll(".dots button").forEach((d, i) => {
      d.classList.toggle("active", i === current);
      if (i === current) d.setAttribute("aria-current", "true");
      else d.removeAttribute("aria-current");
    });
  };
  if (instant) {
    image.dataset.swapToken = String((Number(image.dataset.swapToken) || 0) + 1);
    setResponsiveImage(image, p.image, "100vw");
    render();
    image.classList.remove("changing", "media-switching");
    title.classList.remove("changing");
    role.classList.remove("changing");
    locked = false;
    return;
  }
  image.classList.add("changing");
  title.classList.add("changing");
  role.classList.add("changing");
  setTimeout(async () => {
    if (sequence !== showSequence) return;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      image.classList.remove("changing");
      title.classList.remove("changing");
      role.classList.remove("changing");
      locked = false;
    };
    render();
    await swapResponsiveImage(image, p.image, "100vw");
    if (sequence !== showSequence) return;
    finish();
    if (shouldPreloadAdjacent()) {
      preloadResponsiveImage(projects[(current + 1) % projects.length].image, "100vw");
      preloadResponsiveImage(projects[(current - 1 + projects.length) % projects.length].image, "100vw");
    }
  }, 260);
}
const next = () => show(current + 1),
  prev = () => show(current - 1);
document.querySelector("#next-project")?.addEventListener("click", next);
document.querySelector("#next-project-small").onclick = next;
document.querySelector("#prev-project").onclick = prev;
let workSwipeStart = null;
work.addEventListener("pointerdown", (event) => {
  if (event.target.closest("button,a")) return;
  workSwipeStart = { x: event.clientX, y: event.clientY };
});
work.addEventListener("pointerup", (event) => {
  if (!workSwipeStart || innerWidth > 760) return;
  const dx = event.clientX - workSwipeStart.x;
  const dy = event.clientY - workSwipeStart.y;
  workSwipeStart = null;
  if (Math.abs(dx) < 54 || Math.abs(dx) <= Math.abs(dy)) return;
  dx < 0 ? next() : prev();
});
work.addEventListener("pointercancel", () => (workSwipeStart = null));
const navigateNote = (direction) => {
  if (noteNavLocked) return;
  noteNavLocked = true;
  const buttons = [document.querySelector("#note-prev"), document.querySelector("#note-next")];
  buttons.forEach((button) => (button.disabled = true));
  note.classList.add("is-switching");
  setTimeout(() => {
    show(current + direction, true);
    fillNote();
    enhancePortfolioRails();
    registerMedia(note);
    note.scrollTo(0, 0);
    setProjectRoute(current, true);
    document.title = `${projects[current].title} — Yutong Chen`;
    document.querySelector('meta[name="description"]').content = projects[current].copy;
    note.classList.remove("is-switching");
    noteNavLocked = false;
    buttons.forEach((button) => (button.disabled = false));
  }, reducedMotion ? 0 : 140);
};
document.querySelector("#note-next").onclick = () => navigateNote(1);
document.querySelector("#note-prev").onclick = () => navigateNote(-1);
addEventListener("keydown", (e) => {
  const isInteractive = e.target.closest?.("button,a,input,textarea,select");
  const overlayOpen = note.classList.contains("open") || document.querySelector(".panel.open");
  if (note.classList.contains("open") && !isInteractive && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    e.preventDefault();
    navigateNote(e.key === "ArrowRight" ? 1 : -1);
    return;
  }
  if (!overlayOpen && !isInteractive && currentView === "home" && e.key === "ArrowDown") {
    enterWork();
    return;
  }
  if (
    !overlayOpen && !isInteractive && currentView === "work" &&
    (e.key === "ArrowRight" || e.key === "ArrowDown")
  )
    next();
  if (!overlayOpen && !isInteractive && currentView === "work" && (e.key === "ArrowLeft" || e.key === "ArrowUp"))
    prev();
  if (e.key === "Escape") {
    if (note.classList.contains("open")) closeNote();
    else if (document.querySelector(".panel.open")) closePanels();
  }
});

let pageNavigationLocked = false;
const changeTopLevelView = (direction) => {
  if (pageNavigationLocked || note.classList.contains("open") || document.querySelector(".panel.open")) return false;
  if (direction > 0 && currentView === "home") enterWork();
  else if (direction > 0 && currentView === "work") next();
  else if (direction < 0 && currentView === "work" && current === 0) returnHome();
  else if (direction < 0 && currentView === "work") prev();
  else return false;
  pageNavigationLocked = true;
  setTimeout(() => (pageNavigationLocked = false), reducedMotion ? 0 : 760);
  return true;
};
addEventListener("wheel", (event) => {
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || Math.abs(event.deltaY) < 18) return;
  if (changeTopLevelView(Math.sign(event.deltaY))) event.preventDefault();
}, { passive: false });

let pageSwipeStart = null;
[home, work].forEach((screen) => {
  screen.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || event.target.closest("button,a")) return;
    pageSwipeStart = { x: event.clientX, y: event.clientY };
  });
  screen.addEventListener("pointerup", (event) => {
    if (!pageSwipeStart) return;
    const dx = event.clientX - pageSwipeStart.x;
    const dy = event.clientY - pageSwipeStart.y;
    pageSwipeStart = null;
    if (Math.abs(dy) < 60 || Math.abs(dy) <= Math.abs(dx)) return;
    changeTopLevelView(dy < 0 ? 1 : -1);
  });
  screen.addEventListener("pointercancel", () => (pageSwipeStart = null));
});
function closePanels(restoreFocus = true) {
  document.querySelectorAll(".panel").forEach((p) => {
    p.classList.remove("open");
    p.setAttribute("aria-hidden", "true");
  });
  syncInteractiveState();
  if (restoreFocus && overlayOpener?.isConnected) overlayOpener.focus();
}
document.querySelectorAll("[data-open]").forEach(
  (b) =>
    (b.onclick = () => {
      overlayOpener = b;
      closePanels(false);
      const p = document.querySelector(`[data-panel="${b.dataset.open}"]`);
      p.classList.add("open");
      p.setAttribute("aria-hidden", "false");
      syncInteractiveState();
      registerMedia(p);
      p.querySelector("[data-close]")?.focus();
    }),
);
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = closePanels));
const chipProjects = {
  "Human–Computer Interaction (HCI) / 人机交互": ["Closet X", "VIVID", "PoopSlaves", "Navigating the Past"],
  "Creativity & Cognition / 创造力与认知": ["Plantiever’s Illusion", "Value Machine", "Plated Fantasies"],
  "Human–AI Interaction / 人与 AI 交互": ["VIVID", "Closet X"],
  "Human–AI Co-Creation / 人机共创": ["VIVID"],
  "Feedback-Driven Interaction / 反馈驱动交互": ["PoopSlaves", "Fetorium", "Plated Fantasies"],
  "Creative Agency / 创造能动性": ["Value Machine", "PoopSlaves"],
  "Embodied Interaction / 具身交互": ["PoopSlaves", "Fetorium", "Plated Fantasies", "The Forbidden Hue"],
  "Speculative Interactive Systems / 推想型交互系统": ["PoopSlaves", "Fetorium", "Feeding Fear / PEEEP"],
  "AI-Assisted Prototyping / AI 辅助原型开发": ["VIVID", "Closet X"],
  "UX Research": ["Closet X", "Navigating the Past", "VIVID"],
  "User Studies": ["VIVID", "Closet X"],
  "Field Interviews": ["VIVID", "Drown in Algae", "The Forbidden Hue"],
  "Site Observation": ["Navigating the Past", "The Forbidden Hue", "Drown in Algae"],
  "Accessibility Audits": ["Navigating the Past"],
  "Interactive Prototyping": ["VIVID", "Closet X", "PoopSlaves", "Plated Fantasies", "Fetorium"],
  "OpenAI Codex": ["VIVID"],
  "Figma": ["Closet X", "VIVID", "Navigating the Past"],
  "Unreal Engine": ["PoopSlaves"],
  "TouchDesigner": ["PoopSlaves", "Plated Fantasies", "Fetorium"],
  "Blender": ["PoopSlaves"],
  "Rhino 3D": ["Closet X"],
  "Arduino": ["Plated Fantasies"],
  "Adobe Creative Suite": ["Plantiever’s Illusion", "The Forbidden Hue", "Drown in Algae"],
  "Procreate": ["The Forbidden Hue", "Navigating the Past"],
  "Human–Computer Interaction": ["Closet X", "VIVID", "PoopSlaves", "Navigating the Past"],
  "Creativity & Cognition": ["Plantiever’s Illusion", "Value Machine", "Plated Fantasies"],
  "Human–AI Interaction": ["VIVID", "Closet X"],
  "Human–AI Co-Creation": ["VIVID"],
  "Feedback-Driven Interaction": ["PoopSlaves", "Fetorium", "Plated Fantasies"],
  "Creative Agency": ["Value Machine", "PoopSlaves"],
  "Embodied Interaction": ["PoopSlaves", "Fetorium", "Plated Fantasies", "The Forbidden Hue"],
  "Speculative Interactive Systems": ["PoopSlaves", "Fetorium", "Feeding Fear / PEEEP"],
  "AI-Assisted Prototyping": ["VIVID", "Closet X"],
};
const openProjectFromAbout = (title, source) => {
  const projectIndex = projects.findIndex((project) => project.title === title);
  if (projectIndex < 0) return;
  const originPanel = source.closest("[data-panel]");
  detailOriginPanel = originPanel
    ? { name: originPanel.dataset.panel, scrollTop: originPanel.scrollTop }
    : null;
  closePanels(false);
  show(projectIndex, true);
  openNote();
};
const closeProjectReveals = () => {
  document.querySelectorAll(".cv-project-reveal").forEach((reveal) => reveal.remove());
  document.querySelectorAll(".is-project-picker-active").forEach((link) => {
    link.classList.remove("is-project-picker-active");
    link.setAttribute("aria-expanded", "false");
  });
};
const projectPickerLinks = document.querySelectorAll(".research-interests [data-project-title],.cv-chip-section [data-project-title]");
projectPickerLinks.forEach((link) => {
  link.setAttribute("aria-expanded", "false");
});
document.querySelector('[data-panel="about"]').addEventListener("click", (event) => {
  const link = event.target.closest(".research-interests [data-project-title],.cv-chip-section [data-project-title]");
  if (!link) return;
  event.preventDefault();
  const wasOpen = link.classList.contains("is-project-picker-active");
  closeProjectReveals();
  if (wasOpen) return;
  const reveal = document.createElement("div");
  reveal.className = "cv-project-reveal";
  reveal.id = `cv-project-reveal-${[...projectPickerLinks].indexOf(link)}`;
  link.classList.add("is-project-picker-active");
  link.setAttribute("aria-expanded", "true");
  link.setAttribute("aria-controls", reveal.id);
  (chipProjects[link.textContent.trim()] || [link.dataset.projectTitle]).forEach((projectTitle) => {
    const project = projects.find((item) => item.title === projectTitle);
    if (!project) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cv-project-option";
    button.setAttribute("aria-label", `Open project: ${project.title}`);
    button.innerHTML = `<img src="${media(projectThumbnail(project.image))}" alt="" loading="lazy"><span>${project.title}</span>`;
    button.onclick = () => openProjectFromAbout(project.title, link);
    reveal.append(button);
  });
  link.closest("ul").insertAdjacentElement("afterend", reveal);
});
document.querySelectorAll("[data-project-title]").forEach((link) => {
  if (link.closest(".research-interests,.cv-chip-section")) return;
  link.onclick = (event) => {
    event.preventDefault();
    openProjectFromAbout(link.dataset.projectTitle, link);
  };
});
const note = document.querySelector("#project-note");
function fillNote() {
  const p = projects[current];
  const videos = projectVideos[current];
  note.classList.toggle(
    "poop-note",
    ["PoopSlaves", "Plantiever’s Illusion", "Value Machine", "Fetorium", "Plated Fantasies", "Closet X", "Navigating the Past", "VIVID", "Feeding Fear / PEEEP", "Drown in Algae", "The Forbidden Hue", "Community Feedback in Vibe Coding", "Sketches as Previews"].includes(p.title),
  );
  note.classList.toggle("paper-note", Boolean(p.paperPdf));
  note.classList.toggle("community-note", p.title === "Community Feedback in Vibe Coding");
  note.classList.toggle("sketches-note", p.title === "Sketches as Previews");
  note.classList.toggle("single-video-note", videos.length === 1 || p.title === "VIVID");
  note.classList.toggle("plantiever-note", p.title === "Plantiever’s Illusion");
  note.classList.toggle("value-note", p.title === "Value Machine");
  note.classList.toggle("fetorium-note", p.title === "Fetorium");
  const detailHeroImages = {
    "Plated Fantasies": "assets/projects/plated-fantasies/detail/hero.jpg",
    "Closet X": "assets/projects/closet-x/gallery/outcome-01.jpg",
    "Navigating the Past": p.image,
    VIVID: p.image,
    "Feeding Fear / PEEEP": p.image,
    "Drown in Algae": p.image,
    "The Forbidden Hue": p.image,
    "Community Feedback in Vibe Coding": p.image,
    "Sketches as Previews": p.image,
  };
  const caseHero = document.querySelector(".case-hero");
  const detailHeroImage = detailHeroImages[p.title];
  if (detailHeroImage)
    caseHero.style.setProperty("background-image", `url('${media(detailHeroImage)}')`, "important");
  else caseHero.style.removeProperty("background-image");
  document.querySelector("#note-type").textContent = p.medium;
  document.querySelector("#note-title").textContent = p.title;
  document.querySelector("#case-video-links").innerHTML = p.title === "VIVID"
    ? `<a href="${VIVID_PLATFORM_URL}" target="_blank" rel="noreferrer">Open platform / 访问平台 ↗</a>`
    : videos.map((v, i) => `<a href="https://youtu.be/${v.id}" target="_blank" rel="noreferrer">${videos.length > 1 ? `Video ${i + 1}` : "Watch video"} · ${v.label} ↗</a>`).join("");
  document.querySelector("#note-copy").textContent = p.copy;
  document.querySelector("#note-cn").textContent = caseCn[current];
  tagButtons(current, document.querySelector("#case-tags"));
  document.querySelector("#case-count").textContent =
    `${String(current + 1).padStart(2, "0")} / ${String(projects.length).padStart(2, "0")}`;
  const previousProject = projects[(current - 1 + projects.length) % projects.length];
  const nextProject = projects[(current + 1) % projects.length];
  const previousButton = document.querySelector("#note-prev");
  const nextButton = document.querySelector("#note-next");
  previousButton.setAttribute("aria-label", `Previous project: ${previousProject.title}`);
  nextButton.setAttribute("aria-label", `Next project: ${nextProject.title}`);
  if (p.title === "COSMIC 1001") {
    document.querySelector("#case-sections").innerHTML = `
      <section class="case-section cosmic-overview">
        <div class="case-label"><span>01</span><h3>Project &amp; exhibition<small>项目与艺术展</small></h3></div>
        <div class="case-body">
          <div class="bilingual-pair"><p lang="en">COSMIC 1001 turns the history of space exploration into a speculative news experience. Visitors browse an archive of past missions, ask questions about possible futures, and encounter AI-generated news stories that gather in a shared “Future Tunnel.” I joined the project by chance while travelling in Australia and later participated in presenting the work in the Interactive Art exhibition at ACM Multimedia 2026 in Rio de Janeiro, Brazil.</p><p class="case-cn" lang="zh-CN">COSMIC 1001 将太空探索史转化为关于未来的新闻体验：观众浏览历史任务档案、提出关于未来的问题，并观看 AI 生成的未来新闻汇入共享的“Future Tunnel”。我在澳洲旅行期间偶然加入这个项目，之后参与作品在巴西里约热内卢 ACM Multimedia 2026 Interactive Art 艺术展的展示。</p></div>
          <div class="cosmic-links"><a href="https://2026.acmmm.org/site/ACMMM2026_Full_Programme.pdf" target="_blank" rel="noreferrer">Official conference programme / 会议官方日程 ↗</a><a href="https://doi.org/10.1145/3767308.3838312" target="_blank" rel="noreferrer">Published paper / 正式论文 ↗</a><a href="https://player.vimeo.com/video/1185854585" target="_blank" rel="noreferrer">Open project video on Vimeo ↗</a></div>
        </div>
      </section>
      <section class="case-section cosmic-paper">
        <div class="case-label"><span>02</span><h3>Publication record<small>论文信息</small></h3></div>
        <div class="case-body"><h4>COSMIC 1001: Engaging Future Speculation on Space Exploration with Generative AI</h4><p>Lingyu Peng, Yu Liang, Ying Zhang, Chang Ge, and Qingchuan Li. ACM Multimedia 2026. DOI: 10.1145/3767308.3838312.</p><p class="case-cn" lang="zh-CN">说明：你参与的是 COSMIC 1001 的 Interactive Art 艺术展展示；上述论文的正式作者名单不含你的姓名，因此此处将论文作为项目背景信息列出，不将论文署名或研究贡献归于你。</p></div>
      </section>
      <section class="cosmic-gallery-section"><header><span>03</span><div><h3>Exhibition in Rio<small>里约展览现场</small></h3></div></header><div class="cosmic-gallery cosmic-exhibition-gallery">
        <figure><img src="assets/projects/cosmic-1001/exhibition-01.jpg" alt="COSMIC 1001 exhibition display at ACM Multimedia 2026" loading="lazy"><figcaption>作品在 ACM Multimedia 2026 Interactive Art 展区展出</figcaption></figure>
        <figure><img src="assets/projects/cosmic-1001/exhibition-02.jpg" alt="COSMIC 1001 poster and screen at the exhibition" loading="lazy"><figcaption>COSMIC 1001 展板与现场屏幕</figcaption></figure>
        <figure><img src="assets/projects/cosmic-1001/exhibition-03.jpg" alt="A visitor viewing the COSMIC 1001 exhibition" loading="lazy"><figcaption>观众在展览现场观看作品</figcaption></figure>
      </div></section>
      <section class="cosmic-gallery-section"><header><span>04</span><div><h3>Project visuals<small>项目视觉</small></h3></div></header><div class="cosmic-gallery cosmic-visual-gallery">
        <figure><img src="assets/projects/cosmic-1001/visual-01.png" alt="Speculative orbital station near Saturn" loading="lazy"><figcaption>土星轨道空间站场景</figcaption></figure>
        <figure><img src="assets/projects/cosmic-1001/visual-02.png" alt="Large speculative orbital habitat among Saturn's rings" loading="lazy"><figcaption>土星环附近的未来栖居空间</figcaption></figure>
        <figure><img src="assets/projects/cosmic-1001/visual-03.png" alt="COSMIC 1001 future news interface" loading="lazy"><figcaption>COSMIC 1001 未来新闻交互界面</figcaption></figure>
      </div></section>
      <section class="cosmic-video-section"><header><span>05</span><div><h3>Project video<small>作品视频</small></h3></div></header><div class="cosmic-video-frame"><iframe src="https://player.vimeo.com/video/1185854585?app_id=122963" title="COSMIC 1001 project video" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div></section>`;
    return;
  }
  if (p.title === "From Picking Up to Opening Up") {
    document.querySelector("#case-sections").innerHTML = `
      <section class="case-section hcii-acceptance">
        <div class="case-label"><span>01</span><h3>HCII 2027 acceptance<small>论文录用</small></h3></div>
        <div class="case-body">
          <h4>From Picking Up to Opening Up: Designing Telephone-Based AI Interaction for Student Emotional Expression</h4>
          <p>Junrui Lu, Yutong Chen, and Shumeng Hou. Accepted for presentation at the HCII 2027 Conference and for publication in the Springer conference proceedings.</p>
          <p class="case-cn" lang="zh-CN">论文提案已获 HCII 2027 接收，将作会议报告并收录于 Springer 会议论文集，前提是按时提交最终稿并完成会议注册。作者：Junrui Lu、Yutong Chen、Shumeng Hou。最终稿提交截止日期：2027 年 1 月 29 日；注册截止日期：2027 年 2 月 12 日。</p>
          <div class="cosmic-links"><a href="https://2027.hci.international/guidelines-for-final-camera-ready-papers.html" target="_blank" rel="noreferrer">Camera-ready guidelines ↗</a><a href="https://2027.hci.international/program.html" target="_blank" rel="noreferrer">HCII 2027 programme ↗</a><a href="https://2027.hci.international/proceedings.html" target="_blank" rel="noreferrer">Conference proceedings ↗</a></div>
        </div>
      </section>`;
    return;
  }
  if (p.title === "PoopSlaves") {
    renderPoopSlaves();
    return;
  }
  const leadWithDesignSection = ["Closet X", "Navigating the Past"].includes(p.title);
  const sections = p.paperPdf || ["Plantiever’s Illusion", "Fetorium", "Plated Fantasies", "Drown in Algae", "VIVID"].includes(p.title) || leadWithDesignSection
    ? []
    : [["01", "Final outcome", "最终成果", p.copy, caseCn[current]]];
  const detailOutcomeImages = {
    "Closet X": "assets/projects/closet-x/gallery/final-outcome-portfolio.webp",
    "Navigating the Past": "assets/projects/navigating-the-past/gallery/outcome-01.webp",
    "Feeding Fear / PEEEP": "assets/projects/feeding-fear/gallery/outcome-01.webp",
    "The Forbidden Hue": "assets/projects/forbidden-hue/gallery/outcome-01.webp",
  };
  const outcomeImage = detailOutcomeImages[p.title] || p.image;
  document.querySelector("#case-sections").innerHTML = sections.map((s) => `<section class="case-section"><div class="case-label"><span>${s[0]}</span><h3>${s[1]}<small>${s[2]}</small></h3></div><div class="case-body"><div class="bilingual-pair"><p lang="en">${s[3]}</p><p class="case-cn" lang="zh">${s[4]}</p></div>${!["Plantiever’s Illusion", "Value Machine"].includes(p.title) ? `<img class="outcome-image" data-src="${outcomeImage}" alt="${p.title} final outcome" loading="lazy" decoding="async">` : ""}</div></section>`).join("");
  const container = document.querySelector("#case-sections"),
    publication = publications[current];
  let sectionNumber = sections.length + 1;
  const appendEditorial = (title, cnTitle, body) =>
    container.insertAdjacentHTML("beforeend", `<section class="case-section case-editorial-section"><div class="case-label"><span>${String(sectionNumber++).padStart(2, "0")}</span><h3>${title}<small>${cnTitle}</small></h3></div><div class="case-body case-editorial">${body}</div></section>`);
  const appendOutcome = () =>
    container.insertAdjacentHTML("beforeend", `<section class="case-section"><div class="case-label"><span>${String(sectionNumber++).padStart(2, "0")}</span><h3>Final outcome<small>最终成果</small></h3></div><div class="case-body"><div class="bilingual-pair"><p lang="en">${p.copy}</p><p class="case-cn" lang="zh-CN">${caseCn[current]}</p></div><img class="outcome-image" data-src="${outcomeImage}" alt="${p.title} final outcome" loading="lazy" decoding="async"></div></section>`);
  if (p.paperPdf) {
    const bilingual = (en, cn) => `<div class="bilingual-pair"><p lang="en">${en}</p><p class="case-cn" lang="zh-CN">${cn}</p></div>`;
    appendEditorial("Paper & people", "论文与作者", `<div class="paper-record"><h4>${p.paperTitle}</h4><p>${p.paperAuthors}</p><p class="paper-status">${p.paperStatus}</p><a class="paper-download" href="${p.paperPdf}" target="_blank" rel="noreferrer">Read full manuscript / 阅读完整手稿 ↗</a></div>`);
    appendEditorial("Research overview", "研究概述", bilingual(p.copy, caseCn[current]));
    appendEditorial("Research questions", "研究问题", bilingual(p.paperQuestion, p.paperQuestionCn));
    const studyImage = p.paperInlineImage ? `<figure class="research-figure"><img class="paper-inline-image" src="${p.paperInlineImage}" alt="CoVibe workflow and study design" loading="lazy" decoding="async"><figcaption>CoVibe workflow and two-stage study / CoVibe 工作流与两阶段研究</figcaption></figure>` : "";
    appendEditorial("Study design", "研究设计", `<div class="${p.paperInlineImage ? "covibe-study-layout" : ""}">${bilingual(p.paperMethods, p.paperMethodsCn)}${studyImage}</div>`);
    const findingsFigures = p.detailImages?.length ? `<div class="covibe-research-figures">${p.detailImages.map((src, index) => `<figure class="research-figure"><img src="${src}" alt="${p.paperTitle}, research figure ${index + 1}" loading="lazy" decoding="async"><figcaption>${index === 0 ? "Research findings / 研究发现" : "Community contribution analysis / 社区贡献分析"}</figcaption></figure>`).join("")}</div>` : "";
    appendEditorial("Key findings", "主要发现", `${bilingual(p.paperFindings, p.paperFindingsCn)}${findingsFigures}`);
    appendEditorial("Contribution", "研究贡献", bilingual(p.paperContribution, p.paperContributionCn));
    appendEditorial("Limitations", "研究局限", bilingual(p.paperLimitations, p.paperLimitationsCn));
    appendEditorial("Citation", "引用信息", `<div class="paper-record"><p>${p.paperAuthors}. ${p.paperTitle}. Research manuscript.</p><p class="case-cn">研究手稿；尚非已录用或已发表论文。</p></div>`);
    const manuscriptReader = p.paperPagePrefix ? `<div class="paper-scroll-reader" role="region" tabindex="0" aria-label="${p.paperTitle}">${Array.from({ length: p.paperPageCount }, (_, index) => {
      const pageSrc = `${p.paperPagePrefix}${String(index + 1).padStart(2, "0")}.jpg`;
      const source = index < 2 ? `src="${pageSrc}"` : `data-paper-src="${pageSrc}"`;
      return `<img ${source} alt="${p.paperTitle}, page ${index + 1} of ${p.paperPageCount}" loading="lazy" decoding="async" fetchpriority="low">`;
    }).join("")}</div>` : "";
    appendEditorial("Research manuscript", "研究手稿", `<a class="paper-download" href="${p.paperPdf}" target="_blank" rel="noreferrer">Open readable PDF / 打开全文 PDF ↗</a>${manuscriptReader}`);
    container.querySelectorAll(".paper-scroll-reader").forEach(hydratePaperReader);
    return;
  }
  const appendImageGallery = (title, images, className) => {
    container.insertAdjacentHTML(
      "beforeend",
      `<section class="plantiever-gallery ${className}" aria-label="${title} image gallery">
        <div class="plantiever-gallery-stage">
          <figure class="plantiever-gallery-peek plantiever-gallery-peek--prev"><img alt="Previous ${title} image"></figure>
          <figure class="plantiever-gallery-main"><img alt="${title} image 1 of ${images.length}" loading="eager"></figure>
          <figure class="plantiever-gallery-peek plantiever-gallery-peek--next"><img alt="Next ${title} image"></figure>
        </div>
        <footer class="plantiever-gallery-footer">
          <div class="plantiever-gallery-caption"><p>${title}</p><span>Image 01 / ${String(images.length).padStart(2, "0")}</span></div>
          <div class="plantiever-gallery-controls">
            <button type="button" data-gallery-direction="-1" aria-label="Previous image">←</button>
            <button type="button" data-gallery-direction="1" aria-label="Next image">→</button>
          </div>
        </footer>
      </section>`,
    );
    let galleryIndex = 0;
    const gallery = container.querySelector(`.${className}`);
    const main = gallery.querySelector(".plantiever-gallery-main img");
    const previous = gallery.querySelector(".plantiever-gallery-peek--prev img");
    const next = gallery.querySelector(".plantiever-gallery-peek--next img");
    const counter = gallery.querySelector(".plantiever-gallery-caption span");
    const renderGallery = async () => {
      const previousIndex = (galleryIndex - 1 + images.length) % images.length;
      const nextIndex = (galleryIndex + 1) % images.length;
      await Promise.all([
        swapResponsiveImage(main, images[galleryIndex], "70vw"),
        swapResponsiveImage(previous, images[previousIndex], "25vw"),
        swapResponsiveImage(next, images[nextIndex], "25vw"),
      ]);
      main.alt = `${title} image ${galleryIndex + 1} of ${images.length}`;
      counter.textContent = `Image ${String(galleryIndex + 1).padStart(2, "0")} / ${String(images.length).padStart(2, "0")}`;
      preloadResponsiveImage(images[nextIndex], "70vw");
      preloadResponsiveImage(images[previousIndex], "70vw");
    };
    gallery.querySelectorAll("[data-gallery-direction]").forEach((button) => {
      button.onclick = async () => {
        galleryIndex = (galleryIndex + Number(button.dataset.galleryDirection) + images.length) % images.length;
        gallery.classList.add("is-changing");
        await renderGallery();
        gallery.classList.remove("is-changing");
      };
    });
    let pointerStart = null;
    gallery.querySelector(".plantiever-gallery-stage").addEventListener("pointerdown", (event) => {
      pointerStart = event.clientX;
    });
    gallery.querySelector(".plantiever-gallery-stage").addEventListener("pointerup", (event) => {
      if (pointerStart === null || Math.abs(event.clientX - pointerStart) < 45) return;
      gallery.querySelector(`[data-gallery-direction="${event.clientX < pointerStart ? 1 : -1}"]`).click();
      pointerStart = null;
    });
    renderGallery();
  };
  if (p.title === "Drown in Algae") {
    appendEditorial("HKUST InnoBay 2025", "港科大科创营", `<a class="paper-link" href="https://ais.hkust.edu.hk/whats-happening/news/innobay-summer-camp-2025-turning-marine-innovation-action-greater-bay-area" target="_blank" rel="noopener noreferrer">HKUST InnoBay 2025 · Official camp report / 港科大官方报道</a>`);
    appendEditorial("Overview", "项目概述", `
      <div class="bilingual-pair"><p lang="en">Drown in Algae begins with coastal oil pollution in Zhoushan and asks how an environmental process that is difficult for the public to perceive can become visible. The project proposes an eco-art system built around an algal biofilm that participates in oil-pollution remediation and carbon fixation. The installation translates these slow ecological processes into observable information, treating remediation itself as a public interface.</p><p class="case-cn" lang="zh-CN">Drown in Algae 从舟山沿海的石油污染问题出发，探索如何让难以被公众持续感知的海洋污染变得可见。项目提出一套以藻类生物膜为核心的生态艺术系统，设想利用藻类参与石油污染处理与二氧化碳固定，并将缓慢发生的生态过程转化为可观察的信息，让修复本身成为一种公共界面。</p></div>`);
    appendEditorial("Research Question", "研究问题", `
      <div class="bilingual-pair poop-question"><p lang="en">How can invisible marine pollution be made perceptible, and how can people see remediation as it happens?</p><p class="case-cn" lang="zh-CN">我们如何让难以直接感知的海洋污染变得可见，并让公众理解修复正在如何发生？</p></div>`);
    appendEditorial("From Pollution to Perception", "从污染到感知", `
      <div class="bilingual-pair"><p lang="en">Oil pollution does not always remain visibly black. Once dispersed, diluted, or left as a persistent residue, its ecological damage can become distant from everyday experience. Drown in Algae gives visible form to algal growth, pollutant removal, and carbon capture so that slow environmental change can be perceived.</p><p class="case-cn" lang="zh-CN">石油污染并不总是以黑色油污的形式出现。污染在海洋环境中扩散、稀释或长期残留后，生态损害会与公众的日常经验产生距离。Drown in Algae 将藻类生长、污染物处理和碳吸收转化为可见表达，使缓慢的环境变化能够被感知。</p></div>`);
    appendEditorial("System Logic", "系统逻辑", `
      <div class="bilingual-pair"><p class="case-flow" lang="en">Polluted Water → Algae-Based Installation → Pollutant Removal → Algal Growth → Environmental Data → Visual Feedback</p><p class="case-cn case-flow" lang="zh-CN">污染海水 → 藻类生态装置 → 污染物处理 → 藻类生长 → 环境数据记录 → 可视化反馈</p></div>
      <div class="bilingual-pair"><p lang="en">The algal biofilm performs an ecological role while the visual layer translates water conditions, growth, and remediation progress into public-facing information.</p><p class="case-cn" lang="zh-CN">藻类生物膜承担生态功能，视觉层则把水质、藻类生长与修复进度转化为公众可以理解的信息。</p></div>`);
    appendEditorial("Prototype & Estimation", "原型与效能估算", `
      <div class="bilingual-pair"><p lang="en">The prototype contains approximately <strong>1,342.7 cm²</strong> of effective algal biofilm. Using the design assumptions of 0.1 mg/cm²/day oil-removal efficiency and 10 mg/L pollution concentration, its theoretical capacity is approximately <strong>134.27 mg of oil, or 13.4 L of seawater, per day</strong>. These are design-stage estimates, not validated field-performance measurements.</p><p class="case-cn" lang="zh-CN">原型中的藻类生物膜有效面积约为 <strong>1342.7 cm²</strong>。按设计阶段采用的 0.1 mg/cm²/day 净化效率和 10 mg/L 污染浓度估算，理论每日处理量约为 <strong>134.27 mg 石油，即约 13.4 L 海水</strong>。这些数字用于估算装置尺度，并非实际环境部署后的性能验证。</p></div>`);
    appendEditorial("Beyond Remediation", "从修复到公共参与", `
      <div class="bilingual-pair"><p lang="en">The project proposes recording algal growth, pollutant removal, and carbon-fixation data and translating them into a public visual interface. If carbon fixation could later be reliably measured and certified, it might connect to carbon-credit mechanisms as a possible source of long-term operational support. This remains a proposed system model rather than an implemented trading system.</p><p class="case-cn" lang="zh-CN">项目设想持续记录藻类生长、污染处理与碳固定数据，并通过公共视觉界面呈现。如果未来碳固定能够被可靠测量、核算和认证，其环境效益可能进一步连接碳积分机制，为生态装置的长期运行提供支持。这是系统构想，并非已经实现的交易系统。</p></div>
      <div class="bilingual-pair"><p class="case-flow" lang="en">Restore the environment · Reveal ecological change · Support public engagement</p><p class="case-cn case-flow" lang="zh-CN">修复环境 · 呈现变化 · 建立公众参与</p></div>
      <img class="outcome-image" data-src="${p.image}" alt="Drown in Algae ecological installation" loading="lazy" decoding="async">`);
  }
  if (p.title === "Plated Fantasies") {
    appendEditorial("Overview", "项目概述", `
      <div class="bilingual-pair"><p lang="en">Plated Fantasies explores how our perception of familiar foods is shaped by learned cultural and media associations. The project turns food into a tactile interface: touching or pressing different objects triggers corresponding sounds and moving images, remapping familiar objects through multisensory feedback. It asks how we learn to interpret an object and how interaction can make habitual associations visible again.</p><p class="case-cn" lang="zh-CN">Plated Fantasies 探索我们对熟悉食物的感知如何受到文化经验和媒体影像的影响。项目将食物转化为可触摸的交互界面：参与者触碰或按压不同食物时，装置触发对应的声音与动态影像，通过多感官反馈重新映射熟悉物体。项目关注我们如何学会理解一个物体，以及交互如何让习惯性的联想重新变得可见。</p></div>`);
    appendEditorial("Research Question", "研究问题", `
      <div class="bilingual-pair poop-question"><p lang="en">How can sound, touch, and moving image reshape the way we interpret familiar objects?</p><p class="case-cn" lang="zh-CN">交互中的声音、触觉与影像，如何改变我们对熟悉物体的理解？</p></div>`);
    appendEditorial("Interaction Logic", "交互逻辑", `
      <div class="bilingual-pair"><p class="case-flow" lang="en">Touch / Press → Sensor Input → Audiovisual Response → Perceptual Remapping</p><p class="case-cn case-flow" lang="zh-CN">触碰 / 按压食物 → 传感器输入 → 声音与影像触发 → 感知重新映射</p></div>
      <div class="bilingual-pair"><p lang="en">Participants touch or press different food objects. Arduino captures the sensor input and triggers corresponding sound and moving-image responses in TouchDesigner. Connecting tactile input with unexpected audiovisual feedback interrupts automatic interpretations of familiar objects.</p><p class="case-cn" lang="zh-CN">参与者触碰不同的食物装置后，Arduino 读取传感器输入，并触发 TouchDesigner 中对应的声音和动态影像。装置通过连接触觉输入与非预期的视听反馈，打断参与者对熟悉物体的自动判断。</p></div>`);
  }
  if (p.title === "The Forbidden Hue") {
    appendEditorial("Design question", "设计问题", `<div class="bilingual-pair"><p lang="en">How does immersive interaction shape users’ understanding of historical authenticity, cultural identity and narrative power?</p><p class="case-cn" lang="zh-CN">沉浸式交互如何影响用户对历史真实性、文化身份与叙事权力的理解？</p></div>`);
    appendEditorial("Overview", "项目概述", `
      <div class="bilingual-pair"><p lang="en">The Forbidden Hue is a cross-media cultural heritage project combining situated mystery play, digital narrative, and VR. Based on field research in Tiegang Village, cultural materials including Yao and Zhuang wedding customs, rituals, clothing, architecture, and traditional practices were translated into characters, clues, and spatial scenes. Players encounter this material through exploration, investigation, and digital interaction rather than through static explanation.</p><p class="case-cn" lang="zh-CN">《五色缚》是一个融合实景推理、数字叙事与 VR 的文化遗产项目。项目基于铁岗村田野调研，将瑶族、壮族村落中的婚俗、祭祀、服饰、建筑与传统技艺转译为角色、线索和空间场景。玩家通过实地探索、搜证与数字交互逐步理解故事，使文化内容不再只是被观看，而是在行动中被发现。</p></div>`);
    appendEditorial("Interaction Design", "交互设计", `
      <div class="bilingual-pair"><p lang="en">The physical village and virtual scenes form a connected experience space. Players search for clues across real locations and enter Quest VR environments developed in Unity at selected narrative points. At the Pan King altar, players raise a torch using gesture and grip detection, revealing narrative information through bodily movement and changing viewpoints.</p><p class="case-cn" lang="zh-CN">真实村落与虚拟场景共同构成体验空间。玩家在不同地点寻找线索，并在特定节点进入 Unity 构建的 Quest VR 场景。在盘王祭坛中，玩家通过手势与抓握识别举起火把，随着身体移动和视角变化逐步发现空间中的叙事信息。</p></div>`);
    appendEditorial("Design Focus", "设计重点", `
      <div class="bilingual-pair"><p lang="en">The project is less concerned with digitizing as much cultural material as possible than with deciding <strong>how that material is encountered</strong>. The design shifts cultural content from static presentation toward something gradually understood through action:</p><p class="case-cn" lang="zh-CN">这个项目关注的并不是如何把更多文化资料“数字化”，而是如何决定这些资料<strong>以什么方式被遇见</strong>。我更关心的是把文化内容从静态展示转变为一个需要行动才能逐渐理解的过程：</p></div>
      <div class="bilingual-pair"><p class="case-flow" lang="en">Cultural material → Spatial clue → Bodily action → Digital response → Narrative understanding</p><p class="case-cn case-flow" lang="zh-CN">文化材料 → 空间线索 → 身体行动 → 数字反馈 → 叙事理解</p></div>
      <div class="bilingual-pair"><p lang="en">Physical space and VR therefore function not as separate media, but as different information layers within the same experience.</p><p class="case-cn" lang="zh-CN">实景与 VR 在这里并不是两个独立媒介，而是同一体验中的不同信息层。</p></div>`);
    appendEditorial("Takeaway", "项目反思", `
      <div class="bilingual-pair"><p lang="en">The Forbidden Hue led me to think about digitization of cultural heritage as more than reproducing physical content on a screen or inside VR. A more important question is <strong>how interaction changes the process through which people encounter, search for, and make sense of cultural information.</strong> When space, bodily action, and digital media participate in the narrative together, heritage becomes less an object to observe and more an experience assembled through exploration.</p><p class="case-cn" lang="zh-CN">《五色缚》让我开始思考，文化遗产的数字化并不一定意味着把现实内容复制进屏幕或 VR。更重要的问题可能是：<strong>交互如何改变一个人接触、寻找和理解文化信息的过程。</strong>当空间、身体行动和数字媒介共同参与叙事时，文化内容不再只是被观看的对象，而成为一个需要通过探索逐渐建立起来的经验。</p></div>`);
  }
  if (p.title === "Plantiever’s Illusion") {
    appendEditorial("Overview", "项目概述", `
      <div class="bilingual-pair"><p lang="en">In Chinese visual culture, the pine tree is commonly associated with longevity, endurance, blessing, and moral constancy. Through repetition, these associations can become so familiar that they begin to feel natural and self-evident. Plantiever’s Illusion begins with this familiarity. It places pine imagery alongside human bodies, turtles, braided hair, water, and enclosed spaces, using staged performance, superimposition, repeated framing, slowed pacing, and sound to alter the conditions under which the symbol is encountered. Rather than erasing the pine tree’s inherited meaning, the work keeps it recognizable while making its interpretation less stable.</p><p class="case-cn" lang="zh-CN">在中国视觉文化中，松树常与长寿、坚韧、祝福和品格联系在一起。随着这些象征不断被重复，它们也逐渐变得熟悉而稳定，以至于我们很少再意识到自己是如何理解它们的。Plantiever’s Illusion 从这种“过度熟悉”出发，将松树与人体、乌龟、辫发、水和封闭空间重新并置。通过表演影像、叠化、重复构图、缓慢节奏与声音，作品不试图消除松树原有的文化含义，而是改变它被观看和感知的条件。熟悉的吉祥符号因此仍然可以被辨认，却不再只能指向一个稳定的答案。</p></div>`);
    appendEditorial("Core Question", "核心问题", `
      <div class="bilingual-pair poop-question"><p lang="en">How can a digitally mediated moving-image installation disrupt the habitual reading of an auspicious symbol and prompt reflective reinterpretation?</p><p class="case-cn" lang="zh-CN">数字媒介化的动态影像装置如何打断人们对吉祥符号的习惯性解读，并促发反思性的重新诠释？</p></div>`);
    appendEditorial("Study & preliminary findings", "研究与初步发现", `<div class="bilingual-pair"><p lang="en">The published paper reports a pilot interview study with 12 Chinese participants familiar with auspicious imagery, recruited through Xiaohongshu, university networks, and referrals. After viewing the work and installation documentation, participants gave written and verbal responses. Repeated reading and lightweight thematic grouping identified slowed recognition, symbolic tension, and environmental pressure; the analysis did not use formal qualitative coding.</p><p class="case-cn" lang="zh-CN">正式论文报告了一项 12 人探索性访谈研究，参与者均为熟悉吉祥图像的中国观众，通过小红书、大学网络与熟人转介招募。观看作品及装置记录后，参与者提供书面和口头回应。作者通过反复阅读与轻量主题归组，识别出延缓识别、符号张力和环境压力；该分析没有采用正式质性编码。</p></div>`);
    appendEditorial("Contribution & scope", "研究贡献与范围", `<div class="bilingual-pair"><p lang="en">The paper contributes a culturally specific case of reflective design, installation as a mode of inquiry, and an account of lightweight digital mediation. Its small, culturally specific sample was uneven across age and disciplinary background. It cannot establish how viewers unfamiliar with Chinese auspicious imagery would respond. Future work proposes comparative screen-based and installed viewing, a more structured audience protocol, and broader cultural recruitment.</p><p class="case-cn" lang="zh-CN">论文贡献包括文化特定的反思性设计案例、以装置作为研究方式，以及轻量数字媒介如何支持反思的实践认识。样本规模小，具有特定文化背景，年龄和专业分布不均，不能确定不熟悉中国吉祥图像的观众会如何回应。后续研究拟比较屏幕观看与完整装置情境，采用更有结构的观众研究流程，并拓展文化背景。</p></div>`);
    appendEditorial("Takeaway", "项目反思", `
      <div class="bilingual-pair"><p lang="en">This project led me to think about design not only as a way of creating new symbols, but also as a way of changing how existing ones are encountered. Reinterpretation does not always require supplying a new meaning. Sometimes it begins by <strong>slowing down a meaning that has become too automatic.</strong></p><p class="case-cn" lang="zh-CN">这个项目让我开始关注：设计不一定需要创造新的符号，也可以改变我们与既有符号相遇的方式。有时，重新解释并不来自提供一个新的答案，而来自<strong>延缓一个原本过于迅速的答案</strong>。</p></div>`);
  }
  if (p.title === "Closet X") {
    appendEditorial("Design question", "设计问题", `<div class="bilingual-pair"><p lang="en">How can a wardrobe interface support clothing selection and virtual dressing while allowing people to remain at a natural viewing distance from the mirror?</p><p class="case-cn" lang="zh-CN">衣橱界面如何支持服装选择与虚拟试衣，同时让用户保持自然的观看距离？</p></div>`);
    appendEditorial("Key Design Decision", "关键交互决策", `
      <div class="bilingual-pair"><p lang="en">The initial smart-mirror concept relied on touchscreen controls, but this created several problems in use: people would need to repeatedly move toward and away from the mirror, controls placed too high or low could be difficult to reach, and frequent touching would leave fingerprints on the reflective surface. We therefore moved the core interaction to <strong>gesture control</strong>. Users can browse and make selections while remaining at a natural viewing distance, allowing the interface to adapt to the body's position in front of the mirror rather than requiring the body to continually adapt to the screen.</p><p class="case-cn" lang="zh-CN">最初的方案考虑使用触摸屏控制智能试衣镜，但真实使用场景暴露出了明显的问题：用户需要反复靠近和远离镜面，较高或较低的按钮不容易触及，同时触摸也容易在镜面留下指纹。因此，我们最终将核心操作改为<strong>手势交互</strong>。用户可以保持正常试衣距离完成浏览与选择，让交互方式适应镜子前的身体位置，而不是要求身体不断适应屏幕。</p></div>`);
    appendOutcome();
  }
  if (p.title === "Navigating the Past") {
    appendEditorial("Design question", "设计问题", `<div class="bilingual-pair"><p lang="en">How can navigation, spatial installations, and AR connect visitors’ movement through a historic district with its archival stories and place-based memories?</p><p class="case-cn" lang="zh-CN">导航、空间装置与 AR 如何将游客在历史街区中的移动，与档案故事和地方记忆连接起来？</p></div>`);
    appendEditorial("Interaction System", "交互系统", `
      <div class="bilingual-pair"><p lang="en">The project organizes the digital experience of the historic district through three connected spatial interfaces: <strong>path guidance, light-based boundary installations, and AR landmark interaction</strong>. A WeChat Mini Program supports navigation and information access, while real-time visual recognition identifies historic landmarks and location-based triggers connect digital content with the user's position. The interface therefore extends beyond the phone screen, operating together with streets, buildings, and the visitor's physical movement through the district.</p><p class="case-cn" lang="zh-CN">项目将历史街区的数字体验拆分为三个相互连接的空间界面：<strong>路径引导、边界光影装置与地标 AR 交互</strong>。微信小程序负责导航与信息组织，实时视觉识别用于识别历史地标，位置联动则根据用户所在位置触发对应内容。数字界面因此不只存在于手机屏幕中，而是与街道、建筑和人的实际移动共同构成导览过程。</p></div>`);
    appendOutcome();
  }
  if (p.title === "Fetorium") {
    appendEditorial("Overview", "项目概述", `
      <div class="bilingual-pair"><p lang="en">Fetorium is an interactive installation and experimental media artwork with no physical odor. Participants view odor-associated but odorless visual material while a hidden camera captures changes in their facial expression. MediaPipe reads shifts in facial-landmark positions and sends those changes into TouchDesigner as real-time interaction input.</p><p class="case-cn" lang="zh-CN">Fetorium 是一个没有真实气味的交互装置与实验媒体艺术作品。参与者观看与“臭味”相关、但实际上无气味的视觉内容；隐藏摄像头捕捉他们的面部变化，MediaPipe 读取五官关键点的位置变化，并将表情变化作为实时交互输入发送至 TouchDesigner。</p></div>`);
    appendEditorial("Core Question", "核心问题", `
      <div class="bilingual-pair poop-question"><p lang="en">Why do we perceive something as “smelly” even when no odor is physically present?</p><p class="case-cn" lang="zh-CN">当气味并不存在时，我们为什么仍然会觉得某些东西“很臭”？</p></div>`);
    appendEditorial("Interaction Logic", "交互逻辑", `
      <div class="bilingual-pair"><p class="case-flow" lang="en">Odor-associated visual stimulus → Facial reaction → Camera → MediaPipe facial landmarks → TouchDesigner → Odor Seed expansion / turbulence</p><p class="case-cn case-flow" lang="zh-CN">气味关联视觉刺激 → 面部反应 → 摄像头 → MediaPipe 面部关键点 → TouchDesigner → Odor Seed 膨胀 / 躁动</p></div>
      <div class="bilingual-pair"><p lang="en">When participants show visible disgust or discomfort, the Odor Seed expands and moves with greater turbulence. It does not simulate a real smell; it visualizes subjective perception and bodily reaction.</p><p class="case-cn" lang="zh-CN">当参与者出现明显的厌恶或不适表情时，Odor Seed 会膨胀，并产生更剧烈、更躁动的运动状态。它并非模拟真实气味，而是把人的主观感知与身体反应可视化。</p></div>`);
    appendEditorial("Puppet Logic", "木偶设计逻辑", `
      <div class="bilingual-pair"><p lang="en">A puppet can move only when manipulated by an external force. In Fetorium, this becomes a model for how judgments of “stench” can be shaped by inherited associations, social labels, and prejudice rather than direct sensory evidence.</p><p class="case-cn" lang="zh-CN">木偶只能在外力操纵下行动。在 Fetorium 中，这一逻辑对应人如何受到关于“臭”的既有联想、社会标签与偏见影响，而不只是依据直接的感官证据作出判断。</p></div>`);
    appendEditorial("Research Context", "研究背景", `
      <div class="bilingual-pair"><p lang="en">The project began with a childhood encounter with stink bugs and developed through exploratory interviews. Interviewees reported odor stereotypes and social associations attached to particular bodies, occupations, identities, or cultures. These accounts are treated as evidence of socially learned associations, not as objective descriptions of any group.</p><p class="case-cn" lang="zh-CN">项目源于童年时期对臭虫的经历，并通过探索性访谈继续发展。受访者讲述了与特定身体、职业、身份或文化相关的气味刻板印象与社会联想。项目将这些内容理解为社会习得的联想，而不是对任何群体“客观上很臭”的描述。</p></div>`);
    appendEditorial("System Prototype", "系统原型", `
      <div class="poop-system-grid"><article><h4>Camera</h4><p>Captures facial changes without introducing physical odor.</p><p class="case-cn">在没有真实气味的环境中捕捉面部变化。</p></article><article><h4>MediaPipe</h4><p>Reads changes in facial-landmark positions as interaction input.</p><p class="case-cn">读取面部关键点的位置变化并转化为交互输入。</p></article><article><h4>TouchDesigner</h4><p>Transforms facial reactions into Odor Seed expansion and turbulence.</p><p class="case-cn">将面部反应转化为 Odor Seed 的膨胀与躁动。</p></article><article><h4>Projection</h4><p>Returns the changing Odor Seed to the installation space in real time.</p><p class="case-cn">把变化中的 Odor Seed 实时投射回装置空间。</p></article></div>`);
  }
  if (p.title === "VIVID") {
    appendEditorial("Overview", "项目概述", `
      <div class="bilingual-pair"><p lang="en">Vivid is a generative-AI-assisted community memory prototype developed from interviews with approximately <strong>8–10 first-generation residents of Binjiang New Village</strong>. It combines map-based memory nodes, spoken descriptions, and editable AI-generated images. Generated images are treated as prompts for review rather than reconstructions of the past: residents can identify mismatches, add missing details, and continue narrating memories prompted by what they see.</p><p class="case-cn" lang="zh-CN">Vivid 是一个生成式 AI 辅助的社区记忆交互原型，基于对滨江新村约 <strong>8–10 位第一代居民</strong>的访谈展开。平台结合社区地图、居民口述与可编辑的 AI 生成图像。图像不被视为对过去的复原，而是供居民观看、判断与修正的对象；居民可以指出不符合记忆的地方、补充遗漏细节，并继续讲述由图像唤起的内容。</p></div>`);
    appendEditorial("Research Question", "研究问题", `
      <div class="bilingual-pair poop-question"><p lang="en">How can editable AI-generated images support residents in supplementing, correcting, and negotiating place-based memories?</p><p class="case-cn" lang="zh-CN">可编辑的 AI 生成图像如何支持居民补充、修正和协商社区空间记忆？</p></div>`);
    appendEditorial("Interaction Flow", "交互流程", `
      <div class="bilingual-pair"><p class="case-flow" lang="en">Map Node → Spoken Memory → AI Image → Review &amp; Correction → Further Recollection → Revised Version</p><p class="case-cn case-flow" lang="zh-CN">地图地点 → 口述记忆 → AI 图像 → 观看与修正 → 补充记忆 → 新版本</p></div>
      <div class="poop-strategy-grid"><article><h4>1. Locate <small>找到地点</small></h4><p>Residents select a place associated with a memory from the community map.</p><p class="case-cn">居民从社区地图中选择一个与记忆相关的地点。</p></article><article><h4>2. Tell <small>讲述</small></h4><p>They describe remembered spaces, people, activities, and details through speech.</p><p class="case-cn">通过语音描述记忆中的空间、人物、活动和细节。</p></article><article><h4>3. Visualise <small>可视化</small></h4><p>The system turns the account into an image for review and discussion.</p><p class="case-cn">系统根据口述内容生成一张可供讨论的图像。</p></article><article><h4>4. Correct <small>修正</small></h4><p>Residents identify elements that do not match what they remember.</p><p class="case-cn">居民指出图像中不符合自己记忆的内容。</p></article><article><h4>5. Remember Again <small>再次回忆</small></h4><p>Reviewing the image may prompt details omitted from the initial account.</p><p class="case-cn">观看和纠错可能引出此前没有讲出的细节和故事。</p></article><article><h4>6. Revise <small>更新</small></h4><p>Corrections inform a new version while earlier versions remain traceable.</p><p class="case-cn">新的描述与修正进入下一版本，原有版本继续保留。</p></article></div>`);
    appendEditorial("From Image Generation to Memory Interaction", "从生成图像到记忆交互", `
      <div class="bilingual-pair"><p lang="en">Vivid does not treat image generation as the end of the interaction. The more important questions begin after the image appears: <strong>What feels wrong? What is missing? What did the image make you remember?</strong> AI acts as a mediating representation that externalises a memory so residents can inspect, question, and revise it.</p><p class="case-cn" lang="zh-CN">Vivid 并不把“生成一张图片”作为交互终点。更重要的交互发生在图像出现之后：<strong>哪里不对？还缺了什么？这张图又让你想起了什么？</strong> AI 主要承担中介作用，把难以完全通过语言表达的空间记忆暂时外化，让居民拥有一个可以观看、判断和修改的对象。</p></div>`);
    appendEditorial("Multiple Memories", "多人记忆", `
      <div class="bilingual-pair"><p lang="en">The same place may be remembered differently by different residents. The next stage will examine how residents supplement one another's accounts, identify differences, and negotiate what should be preserved. The aim is not a single “correct” version, but an understanding of how shared memories emerge and where differences remain.</p><p class="case-cn" lang="zh-CN">同一个地点可能被不同居民以不同方式记住。下一阶段将观察多位居民如何补充彼此的记忆、指出差异，并协商哪些内容应该被共同保存。目标不是产生唯一的“正确版本”，而是理解共享记忆如何形成，又在哪里保持差异。</p></div>`);
    appendEditorial("Current Stage", "当前阶段", `
      <div class="bilingual-pair"><p lang="en"><strong>Completed:</strong> interviews with approximately 8–10 first-generation residents; initial analysis of place-based memory accounts; a map-based memory interface; voice input; and an editable AI-generated image prototype.</p><p class="case-cn" lang="zh-CN"><strong>已完成：</strong>约 8–10 位第一代居民访谈、社区空间记忆初步分析、地图式记忆界面、语音输入，以及可编辑的 AI 生成图像原型。</p></div>
      <div class="bilingual-pair"><p lang="en"><strong>Next:</strong> user studies examining how residents supplement memories, correct generated representations, and negotiate shared memories.</p><p class="case-cn" lang="zh-CN"><strong>下一步：</strong>开展用户研究，观察居民如何补充记忆、修正生成表征并协商共享记忆。</p></div>`);
    appendEditorial("Research Direction", "后续研究方向", `
      <div class="bilingual-pair"><p lang="en">The next stage asks how tangible or embodied interaction might deepen participation in digital memory experiences without distracting from the memories residents are trying to express.</p><p class="case-cn" lang="zh-CN">下一阶段将研究：当记忆交互从屏幕上的点击和修改扩展到 tangible 或 embodied interaction 时，是否能增强居民的参与和表达，同时避免交互本身分散对记忆内容的注意。</p></div>`);
  }
  if (p.title === "Feeding Fear / PEEEP") {
    appendEditorial("Design question", "创作问题", `<div class="bilingual-pair"><p lang="en">How is fear sustained through institutions, environments, and the social circulation of suspicion?</p><p class="case-cn" lang="zh-CN">恐惧如何通过制度、环境，以及怀疑在社会中的传播而被持续强化？</p></div>`);
    appendEditorial("Approach", "创作路径", `<div class="bilingual-pair"><p lang="en">Feeding Fear / PEEEP approaches this question through experimental moving image. The film is the project’s primary outcome and presents fear as something shaped by its social surroundings. It is presented here as an artistic investigation.</p><p class="case-cn" lang="zh-CN">Feeding Fear / PEEEP 以实验影像回应这一问题。影片是项目的主要成果，将恐惧放回其社会环境中展开观看与思考；本页将其作为艺术创作研究呈现。</p></div>`);
  }
  if (p.title === "Value Machine") {
    appendEditorial("Core Question", "核心问题", `
      <div class="bilingual-pair poop-question"><p lang="en">When does our judgment of an artwork become a judgment of the name attached to it?</p><p class="case-cn" lang="zh-CN">我们是在评价一件作品，还是在评价附着在作品上的名字？</p></div>`);
    appendEditorial("Participatory Mechanism", "参与机制", `
      <div class="bilingual-pair"><p lang="en">Value Machine constructs an exhibition and auction around a fictional high-profile artist. Participants first generate images through an interactive installation without knowing what will happen to them next. These images are then reframed, exhibited, and auctioned under the fictional artist's name.</p><p class="case-cn" lang="zh-CN">Value Machine 围绕一个虚构的知名艺术家构建了一套完整的展览与拍卖机制。参与者首先通过互动装置生成图像，却不知道这些图像之后会发生什么。作品随后被重新包装，以虚构艺术家的名义进入展览，并进一步参与拍卖。</p></div>
      <div class="bilingual-pair"><p lang="en">Once audiences believe that the works belong to an established artist, they begin to reassess and bid on them—including, in some cases, images that they themselves had previously produced. The final reveal destabilizes the relationship between creation, authorship, reputation, and perceived value.</p><p class="case-cn" lang="zh-CN">当观众相信这些作品出自一位具有声望的艺术家时，他们开始重新评价并为这些作品竞价——其中甚至包括他们自己此前生成的内容。最终的揭示让创作、作者身份与市场价值之间的关系重新变得不稳定。</p></div>
      <div class="bilingual-pair"><p class="case-flow" lang="en">Create → Reframe → Exhibit → Bid → Reveal</p><p class="case-cn case-flow" lang="zh-CN">创作 → 重构语境 → 展览 → 竞价 → 揭示</p></div>`);
  }
  if (p.title === "Plantiever’s Illusion") {
    appendImageGallery("Plantiever’s Illusion — Photography", plantieverOutcomeGallery, "plantiever-outcome-gallery");
    container.insertAdjacentHTML(
      "beforeend",
      `<section class="plantiever-storyboard">
        <header><span>${String(sectionNumber).padStart(2, "0")}</span><div><h3>Video Storyboard</h3><p>视频分镜图 · Narrative development</p></div></header>
        <figure><img data-src="assets/projects/plantievers-illusion/process/video-storyboard.webp" alt="Plantiever’s Illusion video storyboard showing two storylines and their combination" loading="lazy" decoding="async"></figure>
      </section>`,
    );
    sectionNumber += 1;
    container.insertAdjacentHTML(
      "beforeend",
      `<section class="poop-research plantiever-research">
        <header><span>${String(sectionNumber).padStart(2, "0")}</span><div><h3>Research & Conference Presentation</h3><p>论文与会议展示</p></div></header>
        <div class="poop-paper-grid plantiever-paper-grid">
          <article class="poop-paper-card--cc plantiever-paper-card--cc">
            <div class="poop-paper-media">
              <img class="poop-paper-media-image is-active" data-src="assets/projects/plantievers-illusion/research/creativity-cognition-poster.webp" alt="ACM Creativity and Cognition 2026 poster for Unsettling the Auspicious Pine" loading="lazy" decoding="async">
              <img class="poop-paper-media-image" data-src="assets/projects/plantievers-illusion/research/creativity-cognition-photo.webp" alt="Unsettling the Auspicious Pine presented at ACM Creativity and Cognition 2026" loading="lazy" decoding="async">
              <span class="poop-paper-count">01 / 02</span>
              <button class="poop-paper-arrow" type="button" aria-label="Show C&amp;C presentation documentation"><span>→</span></button>
            </div>
            <div class="poop-paper-copy"><h4>ACM Creativity &amp; Cognition 2026 · Published poster paper</h4><p>Yutong Chen · Mengyao Guo</p><p>Unsettling the Auspicious Pine: A Digitally Mediated Moving-Image Installation for Reflective Reinterpretation</p><a href="https://scholar.google.com/citations?view_op=view_citation&amp;hl=en&amp;user=yYgrzP8AAAAJ&amp;citation_for_view=yYgrzP8AAAAJ:u5HHmVD_uO8C" target="_blank" rel="noreferrer">Google Scholar / 论文索引 ↗</a><a class="paper-download" href="https://dl.acm.org/doi/full/10.1145/3803784.3816864" target="_blank" rel="noreferrer">Published full text / 正式论文全文 ↗</a><p class="paper-citation">Yutong Chen and Mengyao Guo. 2026. Unsettling the Auspicious Pine: A Digitally Mediated Moving-Image Installation for Reflective Reinterpretation. C&amp;C ’26, 1616–1621. DOI: 10.1145/3803784.3816864.</p></div>
          </article>
        </div>
      </section>`,
    );
    const plantieverCcCard = container.querySelector(".plantiever-paper-card--cc");
    const plantieverCcImages = [...plantieverCcCard.querySelectorAll(".poop-paper-media-image")];
    const plantieverCcArrow = plantieverCcCard.querySelector(".poop-paper-arrow");
    const plantieverCcCount = plantieverCcCard.querySelector(".poop-paper-count");
    let plantieverCcIndex = 0;
    plantieverCcArrow.onclick = () => {
      plantieverCcIndex = (plantieverCcIndex + 1) % plantieverCcImages.length;
      plantieverCcImages.forEach((image, index) =>
        image.classList.toggle("is-active", index === plantieverCcIndex),
      );
      plantieverCcArrow.setAttribute(
        "aria-label",
        plantieverCcIndex === 0
          ? "Show C&C presentation documentation"
          : "Show the Unsettling the Auspicious Pine poster",
      );
      plantieverCcCount.textContent = `${String(plantieverCcIndex + 1).padStart(2, "0")} / 02`;
    };
    sectionNumber += 1;
  }
  if (p.title === "Value Machine") {
    appendImageGallery("Value Machine — Final outcome", valueMachineOutcomeGallery, "value-machine-gallery");
  }
  const selectedPortfolioSeries = portfolioSeries[p.title];
  if (selectedPortfolioSeries) {
    container.insertAdjacentHTML(
      "beforeend",
      `<section class="portfolio-series"><header><span>${String(sectionNumber).padStart(2, "0")}</span><div><h3>MA Application Portfolio Series</h3><p>硕士申请作品集系列套图 · Original full-resolution spreads</p></div><small>Drag or scroll horizontally / 左右滑动</small></header><div class="portfolio-rail">${selectedPortfolioSeries.map((src, i) => `<figure><img data-src="${src}" alt="${p.title} MA application portfolio spread ${i + 1}" loading="lazy"><figcaption>${String(i + 1).padStart(2, "0")} / ${String(selectedPortfolioSeries.length).padStart(2, "0")}</figcaption></figure>`).join("")}</div></section>`,
    );
    sectionNumber += 1;
  }
  if (publication && p.title !== "Plantiever’s Illusion") {
    container.insertAdjacentHTML(
      "beforeend",
      `<section class="case-section publication-section"><div class="case-label"><span>${String(sectionNumber).padStart(2, "0")}</span><h3>Publication<small>相关论文</small></h3></div><div class="case-body"><p>${publication.title}</p><p class="case-cn">${publication.meta}</p><a class="paper-link" href="${publication.url}" target="_blank" rel="noreferrer">Read the paper on Google Scholar / 查看论文 ↗</a></div></section>`,
    );
  }
}

function renderPoopSlaves() {
  const container = document.querySelector("#case-sections");
  const outcomes = [
    {
      image: "assets/projects/poopslaves/gallery/outcome-01.webp",
      title: "A speculative economy built around bodily extraction",
      copy: "The virtual environment turns repetitive bodily labour into a visible system of value, scarcity and unequal accumulation.",
      cn: "虚拟环境将重复的身体劳动转化为可见的价值、稀缺与不平等积累系统。",
    },
    {
      image: "assets/projects/poopslaves/gallery/outcome-02.webp",
      title: "Roles and hierarchies become visible through scale",
      copy: "PoopSlaves, PoopMasters and PoopDeities occupy the same world while receiving radically different agency and rewards.",
      cn: "PoopSlaves、PoopMasters 与 PoopDeities 共处同一世界，却拥有截然不同的能动性与回报。",
    },
    {
      image: "assets/projects/poopslaves/gallery/outcome-03.webp",
      title: "Scarcity is staged as a spatial system",
      copy: "Toilets, pipes and monumental bodies form an arena where extraction is not background logic but the architecture itself.",
      cn: "马桶、管道与巨型身体共同构成竞技场，使价值提取从后台规则变成空间本身。",
    },
    {
      image: "assets/projects/poopslaves/gallery/outcome-04.webp",
      title: "Sanitation becomes spectacle",
      copy: "The arena exaggerates consumption and excretion until bodily infrastructure reads as both absurd entertainment and coercive order.",
      cn: "场景放大消费与排泄，使身体基础设施同时呈现为荒诞娱乐与强制秩序。",
    },
    {
      image: "assets/projects/poopslaves/gallery/outcome-05.webp",
      title: "Cognitive friction interrupts seamless interaction",
      copy: "Delayed feedback and unstable rewards make the player question who controls the system and where the generated value travels.",
      cn: "延迟反馈与不稳定回报迫使玩家追问：谁控制系统，产生的价值最终流向何处？",
    },
  ];
  container.innerHTML = `
    <section class="poop-results">
      <header><span>01</span><div><h3>Final Outcomes</h3><p>最终成果 · RCA homepage-style feature carousel</p></div></header>
      <div class="poop-rca-carousel" aria-label="PoopSlaves final outcomes">
        <button class="poop-rca-arrow poop-rca-arrow--prev" data-poop-direction="-1" aria-label="Previous outcome"><span>←</span></button>
        <figure class="poop-rca-slide" aria-live="polite">
          <img src="${outcomes[0].image}" alt="PoopSlaves final outcome 1 of ${outcomes.length}" loading="eager">
          <figcaption>
            <p class="poop-rca-kicker">FINAL OUTCOME <span>01 / ${String(outcomes.length).padStart(2, "0")}</span></p>
            <h4>${outcomes[0].title}</h4>
            <p class="poop-rca-copy">${outcomes[0].copy}</p>
            <p class="case-cn poop-rca-cn">${outcomes[0].cn}</p>
          </figcaption>
        </figure>
        <button class="poop-rca-arrow poop-rca-arrow--next" data-poop-direction="1" aria-label="Next outcome"><span>→</span></button>
        <div class="poop-rca-mobile-controls" aria-label="Outcome gallery controls">
          <button data-poop-direction="-1" aria-label="Previous outcome"><span>←</span></button>
          <button data-poop-direction="1" aria-label="Next outcome"><span>→</span></button>
        </div>
      </div>
    </section>
    <section class="poop-project-section">
      <header><span>02</span><div><h3>Overview</h3><p>项目概述</p></div></header>
      <div class="poop-project-copy">
        <p lang="en">PoopSlaves constructs a fictional physiological economy in which bodily waste becomes scarce because of its imagined use in medicine, energy, and identity authentication.</p>
        <p lang="zh-CN" class="case-cn">PoopSlaves 构建了一个虚构的生理经济：在这个世界中，排泄物因医疗、能源和身份认证等用途成为稀缺资源。</p>
        <p lang="en">Participants enter the system as producers. Their local actions continuously generate resources, but those resources do not remain under their control. The system redirects, evaluates, and accumulates what they produce, gradually revealing a separation between being able to act and being able to determine the consequences of that action.</p>
        <p lang="zh-CN" class="case-cn">参与者扮演系统中的生产者，通过局部操作不断产生资源。但这些产出并不真正属于生产者。系统会重新转移、估值并累积资源，使参与者逐渐意识到，能够采取行动并不意味着能够控制行动的结果。</p>
        <p lang="en">Rather than explaining bodily commodification, constructed scarcity, and unequal value extraction through narrative alone, the project turns these relationships into rules that participants can encounter through interaction.</p>
        <p lang="zh-CN" class="case-cn">项目以这种刻意设置的不对称关系为核心，将身体商品化、稀缺性制造和不平等价值抽取转化为可以被操作和感知的交互规则，而不是只通过叙事进行描述。</p>
      </div>
    </section>
    <section class="poop-project-section">
      <header><span>03</span><div><h3>Research Question</h3><p>研究问题</p></div></header>
      <div class="poop-project-copy"><h4>C&amp;C 2026 · Excremental Economy</h4><p lang="en">This paper asks whether a speculative interactive system can make bodily commodification and unequal value extraction experientially legible. More specifically, it asks how abstract socio-economic dynamics can be translated into a perceivable environment, how grotesque imagery can support critique without collapsing into pure spectacle, and how interaction can be designed so that participants remain active at the local level while being denied command over the larger system.</p><p class="case-cn" lang="zh-CN">本文探讨推测性交互系统能否让身体商品化与不平等价值抽取成为可被体验和理解的过程。具体而言：如何将抽象的社会经济动态转化为可感知的环境？怪诞图像如何支持批判，而不沦为纯粹奇观？如何设计交互，使参与者在局部保持行动能力，却无法掌控更大的系统？</p><h4>HCII 2026 · Visceral Interaction</h4><p lang="en">How can rule-based VR interaction use embodied cognitive friction to support reflection on labor alienation, value extraction, and constrained agency?</p><p class="case-cn" lang="zh-CN">基于规则的 VR 交互如何利用具身认知摩擦，支持对劳动异化、价值抽取与受限能动性的反思？</p></div>
    </section>
    <section class="poop-project-section">
      <header><span>04</span><div><h3>Interaction Logic</h3><p>交互逻辑</p></div></header>
      <div class="poop-project-copy">
        <p lang="en">Participants begin with local production actions inside the Unreal Engine environment. The resulting resources are routed away and reappear in the TouchDesigner visualization as movement, shifts in value, and system-level accumulation.</p>
        <p lang="zh-CN" class="case-cn">参与者首先在 Unreal Engine 场景中执行局部的生产行为，并生成相应资源。这些资源随后被系统转移，并在 TouchDesigner 界面中以资源流动、价值变化形式重新出现。</p>
        <p lang="en">Participants can produce, trigger, and observe change, but they cannot recover the value they generate, redirect its valuation, or determine where it ultimately accumulates.</p>
        <p lang="zh-CN" class="case-cn">参与者可以生产、触发和观察变化，却无法取回已经产生的价值，也无法重新决定它的估值方式或最终累积的位置。</p>
        <p class="poop-flow" lang="en">Local action → Resource production → System transfer → Revaluation → Accumulation</p>
        <p class="case-cn poop-flow" lang="zh-CN">局部行动 → 资源产生 → 系统转移 → 价值重新分配 → 整体累积</p>
        <p lang="en">The interaction deliberately weakens the usual expectation that a user's input should lead to an outcome they can directly control.</p>
        <p lang="zh-CN" class="case-cn">这种反馈结构有意削弱了“我的输入必然对应我的结果”这一常见交互预期。</p>
      </div>
    </section>
    <section class="poop-project-section">
      <header><span>05</span><div><h3>Design Strategy</h3><p>设计策略</p></div></header>
      <div class="poop-strategy-grid">
        <article><h4>Temporal Friction <small>时间摩擦</small></h4><p lang="en">Delay, repetition, and waiting interrupt the impulse to immediately learn and optimize the system.</p><p class="case-cn" lang="zh-CN">通过等待、重复和延迟，打断玩家快速理解规则并优化操作的惯性。</p></article>
        <article><h4>Feedback Decoupling <small>反馈解耦</small></h4><p lang="en">Actions produce visible feedback without giving participants direct control over the final outcome.</p><p class="case-cn" lang="zh-CN">参与者的行为会产生反馈，但行为与最终结果之间不存在直接的一一对应关系。</p></article>
        <article><h4>Scale Asymmetry <small>尺度不对称</small></h4><p lang="en">Small bodily actions feed into a much larger process of accumulation, creating an asymmetry between individual action and systemic consequence.</p><p class="case-cn" lang="zh-CN">微小、局部的身体行为不断进入更大的资源累积系统，使个人行动与系统结果之间形成明显的尺度差异。</p></article>
      </div>
    </section>
    <section class="poop-project-section">
      <header><span>06</span><div><h3>System Prototype</h3><p>系统原型</p></div></header>
      <div class="poop-system-grid">
        <article><h4>Unreal Engine 5</h4><p lang="en">Builds the real-time 3D environment, spatial hierarchy, character behavior, and event triggers.</p><p class="case-cn" lang="zh-CN">构建实时 3D 世界、空间层级、角色行为以及事件触发机制。</p></article>
        <article><h4>TouchDesigner</h4><p lang="en">Visualizes resource movement, changing values, and accumulation across the system in real time.</p><p class="case-cn" lang="zh-CN">实时呈现资源移动、价值变化以及不同层级中的资源累积。</p></article>
        <article><h4>OSC</h4><p lang="en">Synchronizes interaction events in Unreal Engine with data-state changes in TouchDesigner.</p><p class="case-cn" lang="zh-CN">同步 Unreal Engine 中发生的交互事件与 TouchDesigner 中的数据状态变化。</p></article>
        <article><h4>Blender</h4><p lang="en">Used for character modeling, sculpting, and visual worldbuilding.</p><p class="case-cn" lang="zh-CN">用于角色建模、造型和视觉世界构建。</p></article>
      </div>
    </section>
    <section class="poop-project-section">
      <header><span>07</span><div><h3>Preliminary Observations</h3><p>初步观察 · Early demonstrations</p></div></header>
      <div class="poop-project-copy">
        <p lang="en">During early demonstrations, some participants initially approached PoopSlaves as a system to be learned and optimized. As interaction continued, they began to recognize that becoming more effective at local actions did not give them greater control over the system as a whole. Doing more and determining what happens next became two different forms of agency.</p>
        <p class="case-cn" lang="zh-CN">在早期展示中，一些参与者最初会把 PoopSlaves 当作一个可以被学习和优化的游戏系统。随着交互继续，他们开始发现：提高局部操作效率并不会带来对整个系统的控制。能够“做更多”与能够决定“结果如何发生”是两件不同的事情。</p>
        <p lang="en">The grotesque visual language also worked more clearly when it was tied to role functions, spatial hierarchy, and accumulation rules rather than used as spectacle on its own.</p>
        <p class="case-cn" lang="zh-CN">同时，夸张和怪诞的视觉元素在与角色职能、空间层级以及资源累积规则直接对应时，比单纯作为视觉冲击出现更有效。</p>
      </div>
    </section>
    <section class="poop-research">
      <header><span>08</span><div><h3>Research & Conference Presentations</h3><p>论文与会议展示</p></div></header>
      <div class="bilingual-pair"><p class="poop-method" lang="en">Successive VR prototypes tested how unequal rules, delayed feedback and constrained movement could make bodily commodification felt rather than merely described.</p><p class="case-cn" lang="zh">通过多轮 VR 原型，测试不平等规则、延迟反馈与受限行动如何让身体商品化成为可感的体验，而不只是文字描述。</p></div>
      <div class="poop-paper-grid">
        <article><div class="poop-paper-copy"><h4>AIVRID 2026 · Accepted</h4><p>Experiencing Cognitive Friction through Embodied Interaction in Virtual Reality</p><p>Yutong Chen · First author / 第一作者</p><a href="https://scholar.google.com/scholar?q=Experiencing+Cognitive+Friction+through+Embodied+Interaction+in+Virtual+Reality" target="_blank" rel="noreferrer">Find publication / 检索论文 ↗</a></div></article>
        <article><img data-src="assets/projects/poopslaves/research/hcii-poster.webp" alt="HCII poster for Visceral Interaction" loading="lazy"><div class="poop-paper-copy"><h4>HCII 2026 · Late Breaking Work · Accepted</h4><p>Yutong Chen · Ruijie Du</p><p>Visceral Interaction: Operationalizing Cognitive Friction through Rule-Based VR Economic Simulation</p><a href="https://scholar.google.com/scholar?q=Visceral+Interaction+Operationalizing+Cognitive+Friction+through+Rule-Based+VR+Economic+Simulation" target="_blank" rel="noreferrer">Find publication / 检索论文 ↗</a></div></article>
        <article class="poop-paper-card--cc">
          <div class="poop-paper-media">
            <img class="poop-paper-media-image is-active" data-src="assets/projects/poopslaves/research/creativity-cognition-poster.webp" alt="Creativity and Cognition poster for Excremental Economy" loading="lazy" decoding="async">
            <img class="poop-paper-media-image" data-src="assets/projects/poopslaves/research/creativity-cognition-photo.webp" alt="PoopSlaves poster presented at Creativity and Cognition" loading="lazy" decoding="async">
            <span class="poop-paper-count">01 / 02</span>
            <button class="poop-paper-arrow" type="button" aria-label="Show C&amp;C presentation documentation"><span>→</span></button>
          </div>
          <div class="poop-paper-copy"><h4>ACM Creativity &amp; Cognition 2026 · Published poster paper</h4><p>Yutong Chen · Ruijie Du · Guanyou Li</p><p>Excremental Economy: A Rule-Based Speculative System for Staging Bodily Commodification and Unequal Value Extraction</p><a href="https://scholar.google.com/citations?view_op=view_citation&hl=en&user=yYgrzP8AAAAJ&citation_for_view=yYgrzP8AAAAJ:u-x6o8ySG0sC" target="_blank" rel="noreferrer">Google Scholar / 论文索引 ↗</a><a class="paper-download" href="https://dl.acm.org/doi/full/10.1145/3803784.3816865" target="_blank" rel="noreferrer">Published full text / 正式论文全文 ↗</a><p class="paper-citation">Yutong Chen, Ruijie Du, and Guanyou Li. 2026. Excremental Economy: A Rule-Based Speculative System for Staging Bodily Commodification and Unequal Value Extraction. C&amp;C ’26, 1622–1626. DOI: 10.1145/3803784.3816865.</p></div>
        </article>
      </div>
    </section>
    <section class="poop-project-section">
      <header><span>09</span><div><h3>Study, contribution &amp; limits</h3><p>研究、贡献与范围</p></div></header>
      <div class="poop-project-copy"><h4>HCII · Exploratory study / 探索性研究</h4><p lang="en">The HCII conference poster reports 12 participants, unguided VR interaction, behavioral observation, semi-structured interviews, and open coding with thematic analysis. Participants moved from trying to optimize the system toward questioning its rules; feedback mismatch, bodily effort, and spatial accumulation made constrained control and unequal extraction perceptible.</p><p class="case-cn" lang="zh-CN">HCII 会议海报报告了 12 人探索性研究，包括无引导 VR 交互、行为观察、半结构访谈及开放编码与主题分析。参与者从尝试优化操作转向质疑规则；反馈错位、身体付出与空间累积使受限控制和不平等抽取变得可感。</p><h4>C&amp;C · Work in progress / 进行中的研究</h4><p lang="en">The published C&amp;C paper contributes a four-layer model of production, transfer, valuation, and absorption; a dual-screen Unreal Engine 5–TouchDesigner implementation linked through OSC; and a distinction between agency of action and agency of outcome. This version uses desktop mouse input; large or spherical screens document the display setting, not full-body input. Informal showings and exploratory participant feedback revealed a tension between local operational clarity and partially opaque system-level accumulation. They are not a formal usability evaluation. Future work targets onboarding, feedback cues, structured observation, and interviews.</p><p class="case-cn" lang="zh-CN">正式 C&amp;C 论文贡献包括生产、转移、估值与吸收的四层模型，通过 OSC 连接 Unreal Engine 5 与 TouchDesigner 的双屏实现，以及行动能动性与结果能动性的区分。该版本采用桌面鼠标输入；大屏或球幕属于展示情境，不代表全身输入。非正式展示与探索性参与者反馈揭示了局部操作清晰、系统层累积关系却仍部分不透明的张力，不能视为正式可用性评估。后续研究将改进引导和反馈线索，并开展结构化观察与访谈。</p><p lang="en">These exploratory accounts support design reflection, rather than a claim that the prototype produces lasting attitude change.</p><p class="case-cn" lang="zh-CN">这些探索性材料支持设计反思，不能据此断言原型能够带来持久态度改变。</p></div>
    </section>
    <section class="poop-graduation">
      <header><span>10</span><div><h3>HIT Outstanding Graduation Project</h3><p>哈尔滨工业大学优秀毕业设计</p></div></header>
      <div class="bilingual-pair"><p class="poop-graduation-lead" lang="en">PoopSlaves was presented as Yutong Chen's undergraduate graduation project at Harbin Institute of Technology and received recognition as an Outstanding Graduation Project.</p><p class="case-cn" lang="zh">PoopSlaves 作为陈宇同在哈尔滨工业大学的本科毕业设计进行展出，并获评优秀毕业设计。</p></div>
      <div class="poop-honour-grid">
        <figure><img data-src="assets/projects/poopslaves/research/graduation-display.webp" alt="PoopSlaves undergraduate graduation exhibition display" loading="lazy"><figcaption>Graduation exhibition / 本科毕业设计陈列</figcaption></figure>
        <figure><img data-src="assets/projects/poopslaves/research/graduation-documentation.webp" alt="Graduation exhibition documentation" loading="lazy"><figcaption>Exhibition documentation / 毕设展现场记录</figcaption></figure>
        <figure><img data-src="assets/projects/poopslaves/research/graduation-certificate.webp" alt="Outstanding Graduation Project certificate" loading="lazy"><figcaption>Outstanding Graduation Project certificate / 优秀毕业设计证书</figcaption></figure>
      </div>
    </section>
    <section class="portfolio-series"><header><span>10</span><div><h3>MA Application Portfolio Series</h3><p>硕士申请作品集系列套图 · Original full-resolution spreads</p></div><small>Drag or scroll horizontally / 左右滑动</small></header><div class="portfolio-rail">${poopPortfolioSeries.map((src, i) => `<figure><img data-src="${src}" alt="PoopSlaves MA application portfolio spread ${i + 1}" loading="lazy"><figcaption>${String(i + 1).padStart(2, "0")} / ${String(poopPortfolioSeries.length).padStart(2, "0")}</figcaption></figure>`).join("")}</div></section>`;
  const hero = document.querySelector(".case-hero");
  hero.style.backgroundImage = `linear-gradient(90deg,rgba(0,0,0,.82),rgba(0,0,0,.12)),url('${media("assets/projects/poopslaves/cover/cover.webp")}')`;
  let outcomeIndex = 0;
  const slide = container.querySelector(".poop-rca-slide");
  preloadResponsiveImage(outcomes[1].image, "100vw");
  const updateOutcome = (direction) => {
    outcomeIndex = (outcomeIndex + direction + outcomes.length) % outcomes.length;
    const outcome = outcomes[outcomeIndex];
    slide.classList.add("is-changing");
    setTimeout(async () => {
      const image = slide.querySelector("img");
      await swapResponsiveImage(image, outcome.image, "100vw");
      image.alt = `PoopSlaves final outcome ${outcomeIndex + 1} of ${outcomes.length}`;
      slide.querySelector(".poop-rca-kicker span").textContent = `${String(outcomeIndex + 1).padStart(2, "0")} / ${String(outcomes.length).padStart(2, "0")}`;
      slide.querySelector("h4").textContent = outcome.title;
      slide.querySelector(".poop-rca-copy").textContent = outcome.copy;
      slide.querySelector(".poop-rca-cn").textContent = outcome.cn;
      preloadResponsiveImage(outcomes[(outcomeIndex + 1) % outcomes.length].image, "100vw");
      slide.classList.remove("is-changing");
    }, 180);
  };
  container.querySelectorAll("[data-poop-direction]").forEach((button) => {
    button.onclick = () => {
      updateOutcome(Number(button.dataset.poopDirection));
    };
  });
  let poopSwipeStart = null;
  slide.addEventListener("pointerdown", (event) => {
    poopSwipeStart = { x: event.clientX, y: event.clientY };
  });
  slide.addEventListener("pointerup", (event) => {
    if (!poopSwipeStart) return;
    const dx = event.clientX - poopSwipeStart.x;
    const dy = event.clientY - poopSwipeStart.y;
    poopSwipeStart = null;
    if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return;
    updateOutcome(dx < 0 ? 1 : -1);
  });
  slide.addEventListener("pointercancel", () => (poopSwipeStart = null));
  let ccSlideIndex = 0;
  const ccCard = container.querySelector(".poop-paper-card--cc");
  const ccImages = [...ccCard.querySelectorAll(".poop-paper-media-image")];
  const ccArrow = ccCard.querySelector(".poop-paper-arrow");
  const ccCount = ccCard.querySelector(".poop-paper-count");
  ccArrow.onclick = () => {
    ccSlideIndex = (ccSlideIndex + 1) % ccImages.length;
    ccImages.forEach((image, index) =>
      image.classList.toggle("is-active", index === ccSlideIndex),
    );
    ccArrow.setAttribute(
      "aria-label",
      ccSlideIndex === 0
        ? "Show C&C presentation documentation"
        : "Show the Excremental Economy poster",
    );
    ccCount.textContent = `${String(ccSlideIndex + 1).padStart(2, "0")} / 02`;
  };
}
const projectSlug = (title) =>
  title
    .normalize("NFKD")
    .replace(/[\u2018\u2019']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const setProjectRoute = (index = current, replace = false) => {
  const url = new URL(location.href);
  url.hash = `project/${projectSlug(projects[index].title)}`;
  const state = { project: index, portfolioDetail: true };
  history[replace ? "replaceState" : "pushState"](state, "", url);
};
const clearProjectRoute = () => {
  if (!location.hash.startsWith("#project/")) return;
  history.replaceState({}, "", `${location.pathname}${location.search}`);
};
function enhancePortfolioRails() {
  note.querySelectorAll(".portfolio-rail").forEach((rail) => {
    rail.tabIndex = 0;
    rail.setAttribute("aria-label", "Project portfolio images. Use left and right arrow keys to browse.");
    rail.onkeydown = (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      rail.scrollBy({
        left: (event.key === "ArrowRight" ? 1 : -1) * rail.clientWidth * 0.85,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    };
  });
}
function openNote(updateRoute = true) {
  if (!note.classList.contains("open")) overlayOpener = document.activeElement;
  fillNote();
  document.body.classList.add("detail-open");
  note.classList.add("open");
  note.setAttribute("aria-hidden", "false");
  note.scrollTo(0, 0);
  enhancePortfolioRails();
  registerMedia(note);
  syncInteractiveState();
  note.focus({ preventScroll: true });
  document.title = `${projects[current].title} — Yutong Chen`;
  document.querySelector('meta[name="description"]').content = projects[current].copy;
  if (updateRoute) setProjectRoute();
}
function closeNote(restore = true, updateRoute = true) {
  const categoryToRestore = returnCategory;
  returnCategory = null;
  const panelToRestore = restore && !categoryToRestore ? detailOriginPanel : null;
  if (restore) detailOriginPanel = null;
  note.classList.remove("open");
  document.body.classList.remove("detail-open");
  note.setAttribute("aria-hidden", "true");
  document.title = "Yutong Chen — Portfolio";
  document.querySelector('meta[name="description"]').content = "Yutong Chen is an HCI researcher and creative technologist exploring creativity and cognition, human–AI interaction, embodied interaction and generative systems.";
  syncInteractiveState();
  if (restore && overlayOpener?.isConnected) overlayOpener.focus();
  if (updateRoute) {
    if (history.state?.portfolioDetail) {
      suppressNextRouteRestore = Boolean(categoryToRestore);
      history.back();
    }
    else clearProjectRoute();
  }
  if (restore && categoryToRestore) openCategory(categoryToRestore);
  else if (restore && panelToRestore) {
    const panel = document.querySelector(`[data-panel="${panelToRestore.name}"]`);
    panel?.classList.add("open");
    if (panel) {
      panel.scrollTop = panelToRestore.scrollTop;
      syncInteractiveState();
      panel.querySelector("[data-close]")?.focus();
    }
  }
}
document.querySelector("#read-project").onclick = (event) => {
  if (projects[current].title !== "VIVID") { event.preventDefault(); openNote(); }
};
document.querySelector("#close-note").onclick = closeNote;
let noteSwipeStart = null;
note.addEventListener("pointerdown", (event) => {
  if (!matchMedia("(pointer:coarse)").matches || event.target.closest("button,a,.portfolio-rail,.plantiever-gallery")) return;
  noteSwipeStart = { x: event.clientX, y: event.clientY };
});
note.addEventListener("pointerup", (event) => {
  if (!noteSwipeStart) return;
  const dx = event.clientX - noteSwipeStart.x;
  const dy = event.clientY - noteSwipeStart.y;
  noteSwipeStart = null;
  if (Math.abs(dx) < 64 || Math.abs(dx) <= Math.abs(dy)) return;
  navigateNote(dx < 0 ? 1 : -1);
});
note.addEventListener("pointercancel", () => (noteSwipeStart = null));
const cursor = document.querySelector(".cursor");
const finePointer = matchMedia("(hover:hover) and (pointer:fine)");
let cursorFrame = 0;
const cursorPosition = { x: -80, y: -80, targetX: -80, targetY: -80 };
const paintCursor = () => {
  cursorPosition.x += (cursorPosition.targetX - cursorPosition.x) * 0.2;
  cursorPosition.y += (cursorPosition.targetY - cursorPosition.y) * 0.2;
  cursor.style.transform = `translate3d(${cursorPosition.x}px,${cursorPosition.y}px,0) translate(-50%,-50%)`;
  if (Math.abs(cursorPosition.targetX - cursorPosition.x) > 0.1 || Math.abs(cursorPosition.targetY - cursorPosition.y) > 0.1)
    cursorFrame = requestAnimationFrame(paintCursor);
  else cursorFrame = 0;
};
addEventListener("pointermove", (event) => {
  if (!finePointer.matches || reducedMotion) return;
  cursorPosition.targetX = event.clientX;
  cursorPosition.targetY = event.clientY;
  cursor.classList.remove("is-hidden");
  if (!cursorFrame) cursorFrame = requestAnimationFrame(paintCursor);
});
addEventListener("pointerover", (event) => {
  if (!finePointer.matches) return;
  const target = event.target.closest("button,a,[role='button']");
  cursor.classList.toggle("is-interactive", Boolean(target));
  cursor.classList.toggle("is-media", Boolean(target?.closest(".project-item,.video-preview,.cv-project-card")));
  cursor.dataset.label = target?.closest(".video-preview") ? "PLAY" : target?.closest(".project-item,.cv-project-card") ? "OPEN" : "";
});
addEventListener("pointerout", (event) => {
  if (!event.relatedTarget) cursor.classList.add("is-hidden");
});
addEventListener("pointerdown", () => cursor.classList.add("is-pressed"));
addEventListener("pointerup", () => cursor.classList.remove("is-pressed"));
document.querySelector(".dots button")?.classList.add("active");
const restoreProjectRoute = () => {
  if (suppressNextRouteRestore) {
    suppressNextRouteRestore = false;
    return;
  }
  const routeMatch = location.hash.match(/^#project\/([^/]+)$/);
  if (!routeMatch) {
    if (note.classList.contains("open")) closeNote(true, false);
    return;
  }
  const routedIndex = projects.findIndex(
    (project) => projectSlug(project.title) === routeMatch[1],
  );
  if (routedIndex >= 0) {
    document.querySelector("#route-status").textContent = "";
    enterWork();
    show(routedIndex, true);
    openNote(false);
  } else {
    document.querySelector("#route-status").textContent = "Project not found. Showing the portfolio home page.";
    clearProjectRoute();
    returnHome();
  }
};
addEventListener("popstate", restoreProjectRoute);
syncInteractiveState();
restoreProjectRoute();
