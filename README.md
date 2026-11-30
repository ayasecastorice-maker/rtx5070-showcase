# GeForce RTX 5070 Founders Edition 交互影棚

这个中文单页用同一个程序化显卡模型呈现 360° 自由观察、滚动拆解和散热演示。

## 技术路线

1. **搭建页面与交互。** Vite 构建 React 19、TypeScript 与 Tailwind CSS 应用。Lenis 处理平滑滚动，GSAP ScrollTrigger 将章节位置映射为动画进度，Zustand 在页面与三维场景间共享进度、画质和负载状态。
2. **按实拍重建曲面。** 依据公版显卡六面照片，在 Three.js 中生成 X 形铸框、侧壳滚边、独立散热鳍片和七叶风扇。叶片截面从根部到尖端逐渐扭转。React Three Fiber 驱动场景，PBR 材质配合粗糙度图、微法线和棚拍灯光，表现拉丝金属与扇叶的不同反光。
3. **让标注跟随拆解。** 场景把滚动进度映射到外壳、风扇与鳍片、PCB、裸晶的分离和最终重组。每帧将对应零件上的三维锚点投影到屏幕坐标，作为 SVG 牵引线的端点。
4. **从同一场景生成 Lite 资源。** 实时档用 WebGL 和 GLSL 绘制模型、气流与红外效果。Lite 的首屏和拆解播放预先烘焙的 30 张与 45 张透明 WebP，并读取逐帧锚点。纯软件影棚用 Canvas 2D 绘制，共用三维模型的扇叶截面。

## 构建与验证

运行 `npm ci` 安装依赖，`npm run dev` 启动本地预览。`npm run build` 会先检查 TypeScript，再将静态站点输出至 `dist/`。

修改模型、灯光或机位后，在装有 Chrome 和 Playwright 的环境中运行 `node tools/bake-frames.mjs`，更新序列帧、牵引点和六面图，然后重新构建。`node tools/bench-lite.cjs dist` 可在 Chrome SwiftShader 下复测快速滚动的平均 FPS 和 P95 帧间隔，并校验五段拆解标注。
