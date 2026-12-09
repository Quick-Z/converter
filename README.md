# 换算小工具

人民币金额大写、Unix 时间戳与日期互转、常用单位换算。全部在浏览器本地计算。

纯静态页面，零构建、零依赖，可以直接部署到 Cloudflare Pages。

在线地址：<https://quickconvert.dpdns.org>

## 功能

### 人民币大写

- 支持两位小数，上限到 9999 万亿
- 正确处理「零」「角」「分」「整」，例如 `100000001` → `壹亿零壹元整`
- 同时给出带千分位的小写金额，一键复制
- 可以粘贴带逗号的数字

### 时间戳

- 当前 Unix 秒 / 毫秒实时更新
- 时间戳转本地时间、UTC、ISO 8601、距今多久
- 自动识别秒和毫秒，也可以手动指定
- 日期时间反查时间戳
- 显示本地时区与 UTC 偏移

### 单位换算

长度、面积、体积、重量、温度、速度、数据、时间、压力、角度，共 10 类。

- 双向实时换算，支持交换单位
- 温度按真实公式转换，不是简单比例
- 附带「1 个当前单位等于多少」的常用换算表

## 本地运行

```sh
python3 -m http.server 8080
# 打开 http://localhost:8080/
```

## 部署

```sh
npx wrangler pages deploy . --project-name converter
```

## 测试

纯函数部分可以在 Node 里直接跑：

```sh
node tests/converter.test.cjs
```

## 说明

所有计算都在浏览器完成，不上传任何数据。

## 更多工具

- [设备测试](https://devicecheck.dpdns.org/)
- [PDF 工具箱](https://pdftoolbox.dpdns.org/)
