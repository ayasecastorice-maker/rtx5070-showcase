# GeForce RTX 5070 Founders Edition 交互影棚

在浏览器里翻转一张 RTX 5070 公版显卡。转到双风扇面，可以观察叶片怎样接入轮毂。转到另一面，可以沿 X 形金属外框看到两组鳍片。滚动进入拆解章节，还能追踪显存和裸晶在整卡中的位置。

**[直接打开 360° 自由影棚](https://ayasecastorice-maker.github.io/rtx5070-showcase/#studio)** · [从首页开始](https://ayasecastorice-maker.github.io/rtx5070-showcase/) · [查看模型六面图](public/reference/rtx5070-fe-views.png)

[![自由影棚的 Titanium Daylight 预设，RTX 5070 双风扇面和 X 形铸框朝向镜头](previews/readme/studio.webp)](https://ayasecastorice-maker.github.io/rtx5070-showcase/#studio)

在模型上拖动可以旋转视角，滚轮或双指可以缩放。模型下方可切换黑色影棚（Obsidian Studio）、日光（Titanium Daylight）、透视（X-Ray Cutaway）和线框（Blueprint CAD）。展开「实物照片与模型六面图」可以对照公版样卡的接口挡板、供电侧和尾盖。

## 拆开看结构

向下滚动，或点击拆解区的五个阶段按钮，依次查看金属外框、双轴流散热总成、GDDR7 显存阵列、GB205 核心裸晶和整卡重组。牵引线的一端固定在零件上，可以跟着它看清部件在分离前后的相对位置。[进入逐层拆解](https://ayasecastorice-maker.github.io/rtx5070-showcase/#explode)

![拆解第三阶段。外框和散热总成分离，牵引线指向 PCB 上的 GDDR7 显存，底部「显存」按钮高亮](previews/readme/explode.webp)

## 看气流怎么走

靠近显示接口的风扇将气流导向挡板，尾端风扇对应贯穿鳍片的风道。将「真实金属视角」切换为「红外热成像视角」，拖动 20%–100% 的 GPU 负载滑块，可以观察热区、模拟核心温度与功耗读数的变化。[进入散热仿真](https://ayasecastorice-maker.github.io/rtx5070-showcase/#thermal)

![GPU 负载设为 100% 时的红外仿真。中央热区呈黄白色，两侧标出进风和排风，面板显示模拟读数](previews/readme/thermal.webp)

页面还提供[芯片架构显微镜](https://ayasecastorice-maker.github.io/rtx5070-showcase/#architecture)、[多帧生成与光追对比](https://ayasecastorice-maker.github.io/rtx5070-showcase/#dlss)和[可搜索的规格表](https://ayasecastorice-maker.github.io/rtx5070-showcase/#specs)。

## 技术路线

| 环节 | 实现方式 |
| --- | --- |
| 几何建模 | 用 Three.js 按公版实拍分别生成双环 X 形铸框、石墨嵌板、散热鳍片、七叶风扇和接口内腔。叶片沿半径改变后掠角与厚度。PCIe 金手指每面有 82 个触点，定位缺口将其分为 11 个和 71 个触点的两段。[模型源码](src/scene/GPUModel.tsx) · [公版样卡实拍](https://lanoc.org/review/video-cards/nvidia-rtx-5070-founders-edition?start=2) |
| 材质与灯光 | React Three Fiber 驱动场景。粗糙度图和微法线表现石墨嵌板的细粒表面，轮毂使用沿圆周变化的切线表现车削纹。转动模型时，高光沿轮毂连续移动，外框倒角则反射出窄亮边。[曲面与纹理](src/scene/machining.ts) · [影棚灯光](src/scene/WebGLStage.tsx) |
| 滚动拆解 | Lenis 和 GSAP ScrollTrigger 将章节位置映射为拆解进度，Zustand 在页面与三维场景之间共享状态。实时渲染时，把零件上的三维锚点投影到屏幕坐标，用 SVG 画出牵引线。[滚动控制](src/scroll.ts) · [拆解章节](src/chapters/Opening.tsx) |
| Lite 渲染 | 从同一场景烘焙 30 张首屏和 45 张拆解透明 WebP，同时记录拆解帧的锚点。滚动时按进度换帧。进入自由影棚后，支持 WebGL 2 的设备会加载完整网格，Lite 档按需重绘。无 WebGL 2 时由 Canvas 2D 接管旋转和缩放。[渲染选择](src/scene/Stage.tsx) · [烘焙脚本](tools/bake-frames.mjs) |

![模型近景，拉丝金属倒角沿 X 形交点连续过渡，两侧为散热鳍片](previews/rtx5070-metal-detail.png)

## Lite 档滚动性能

下表记录精修版和上一版在同一台机器上的滚动表现。测试使用 Chrome 158、ANGLE SwiftShader 纯软件渲染、1360 × 890 视口和 DPR 1。每次用 1.5 秒滚动 983 个 CSS 像素，两版交替测试，各跑三轮，合并帧间隔后计算 FPS 和 P95。P95 表示 95% 的帧间隔不超过该值。

| 场景 | 上一版 FPS | 精修版 FPS | 上一版 P95 | 精修版 P95 |
| --- | ---: | ---: | ---: | ---: |
| 首屏首次滚动 | 59.56 | 60.00 | 16.8 ms | 16.8 ms |
| 首屏重复滚动 | 60.00 | 60.00 | 16.7 ms | 16.7 ms |
| 拆解首次滚动 | 60.00 | 60.00 | 16.7 ms | 16.7 ms |
| 拆解重复滚动 | 58.44 | 60.00 | 16.7 ms | 16.8 ms |

计时结束后，脚本还会检查五个代表帧上的标注位置，并在连续滚动中确认五段牵引线都能跟随模型。[原始数据与逐帧记录](benchmarks/lite-precision.json)

## 本地运行与部署

使用 Node.js 22.12 或更高版本和 npm。项目采用 Vite、React、TypeScript 与 Tailwind CSS，模型由浏览器生成，Lite 序列帧已随仓库提供。

```sh
git clone https://github.com/ayasecastorice-maker/rtx5070-showcase.git
cd rtx5070-showcase
npm ci
npm run dev
```

打开终端显示的本地地址，在地址末尾加上 `#studio` 可直接进入自由影棚。运行 `npm run build` 会先检查 TypeScript，再将静态站点输出到 `dist/`。运行 `npm run preview` 可以本地查看生产构建。推送到 `main` 后，GitHub Actions 会按仓库的 Pages 路径重新构建并部署。[部署工作流](.github/workflows/pages.yml)

### 修改模型后怎样验证

修改了几何、材质、灯光或机位后，在安装了 Google Chrome 的环境中运行以下命令。第一条为烘焙和测试工具安装 Playwright，日常启动项目只需上面的 `npm ci`。

```sh
npm install --no-save --package-lock=false playwright
node tools/bake-frames.mjs
npm run build
node tools/bench-lite.cjs dist
```

烘焙脚本会更新 `public/frames/` 的两组序列、`public/reference/` 的模型六面图，以及 `src/scene/bakedAnchors.json` 的牵引点。若只想先检查外观，可运行 `node tools/bake-frames.mjs --preview dist/inspection`，生成同机位的正投影和局部特写。
