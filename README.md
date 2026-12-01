# GeForce RTX 5070 Founders Edition 交互影棚

这个中文单页用同一个程序化显卡模型呈现 360° 自由观察、滚动拆解和散热演示。

## 技术路线

1. **搭建页面与交互。** Vite 构建 React 19、TypeScript 与 Tailwind CSS 应用。Lenis 处理平滑滚动，GSAP ScrollTrigger 将章节位置映射为动画进度，Zustand 在页面与三维场景间共享进度、画质和负载状态。
2. **按实拍重建曲面。** 依据公版显卡六面照片，在 Three.js 中分别建出双环 X 形铸框、折入侧壳的石墨嵌板、倾斜鳍片、七叶风扇和接口内腔。叶根和叶尖的截面分别过渡到轮毂和外环。按材质合并带索引的网格，保留曲面法线。React Three Fiber 驱动场景，PBR 材质区分切削倒角、细粒石墨表面与金属轮毂的反光。[公版样卡实拍](https://lanoc.org/review/video-cards/nvidia-rtx-5070-founders-edition?start=2)
3. **让标注跟随拆解。** 场景把滚动进度映射到外壳、风扇与鳍片、PCB、裸晶的分离和最终重组。每帧将对应零件上的三维锚点投影到屏幕坐标，作为 SVG 牵引线的端点。
4. **从同一场景生成 Lite 资源。** 实时档用 WebGL 和 GLSL 绘制模型、气流与红外效果。Lite 的首屏和拆解播放预先烘焙的 30 张与 45 张透明 WebP，并读取逐帧锚点。自由影棚在支持 WebGL 2 的设备上加载完整网格，Lite 档按需重绘。缺少 WebGL 2 时，Canvas 2D 接管旋转与缩放，共用三维模型的扇叶截面和 PCIe 触点布局。

## 构建与验证

运行 `npm ci` 安装依赖，`npm run dev` 启动本地预览。`npm run build` 会先检查 TypeScript，再将静态站点输出至 `dist/`。

修改模型、灯光或机位后，在装有 Chrome 和 Playwright 的环境中运行 `node tools/bake-frames.mjs`，更新序列帧、牵引点和六面图，然后重新构建。`node tools/bench-lite.cjs dist` 可在 Chrome SwiftShader 下复测快速滚动的平均 FPS 和 P95 帧间隔，并校验五段拆解标注。
