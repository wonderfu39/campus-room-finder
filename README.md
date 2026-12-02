# 哪间空

**我想自习到 16:00，哪间教室能一直用？** 学生选好结束时间就能看到推荐教室。若 305 临时安排答辩，系统会告诉你几点离开、308 为什么合适。改选后仍能学到原定时间。

**[打开三角色工作台](https://wonderfu39.github.io/campus-room-finder/)**　·　[下载离线互动版](https://wonderfu39.github.io/campus-room-finder/roomfinder-demo.zip)　·　[观看 45 秒多端实录](https://wonderfu39.github.io/campus-room-finder/media/multi-role.mp4)　·　[两个版本的发布说明](https://github.com/wonderfu39/campus-room-finder/releases)

[![打开三角色演示录屏](docs/media/poster.jpg)](https://wonderfu39.github.io/campus-room-finder/media/multi-role.mp4)

在线版点身份即可进入。先选 **学生 → 找自习教室**，关注 305。点右上角 **切换**，以社团身份申请 305 的 15:10 答辩，再以管理员身份批准。切回学生就能看到 308 的换室建议。一个标签页内的三个角色共享本次演示，刷新可重来。离线版解压后双击 `index.html`，操作相同。

## 两次发布

| 版本 | 适合展示的场景 | 作品依据 |
| --- | --- | --- |
| `v1.0.0` 期末版 | 学生查询并关注教室，管理员登记临时答辩，学生刷新后收到提醒并换室 | [需求分析、用例规约与 UML](docs/course/requirements.md) |
| `v2.0.0` 面试版 | 借用人和管理员参与审批。学生可比较时间轴、查看一次换室方案，断网恢复后补读提醒 | [浏览器端到端用例](tests/portfolio.cjs) · [并发与恢复实测](docs/benchmark.md) |

## 在本机演示

安装并启动 Docker，在仓库根目录运行：

```sh
docker compose up --build
```

打开 <http://localhost:8080>，点击学生、社团或管理员进入对应工作台。需要演示多端实时联动时，在不同浏览器或独立浏览器配置中分别打开入口，各自选择一个角色。完整服务将申请、审批和自习计划写入 PostgreSQL，重新打开仍可接着操作。演示日为教学楼 A 三层的固定课表，共八间教室。楼层图回答按安排能用多久，现场余座由学生到场确认。

| 角色 | 账号 | 演示密码 |
| --- | --- | --- |
| 学生 | `student` | `roomdemo` |
| 借用人 | `club`、`club2` | `roomdemo` |
| 管理员 | `admin`、`admin2` | `roomdemo` |

1. 在一个会话以学生登录，选 14:00 至 16:00，关注 305。此时 308 正在上课。把结束时间改为 17:30，勾选“可以中途换一次教室”，可看到两段自习和中间的步行时间。
2. 在其他浏览器配置或隐私会话分别登录借用人和管理员。借用人申请 305 的 15:10 至 16:10，管理员批准。学生页面会自动出现提醒。
3. 学生查看理由。308 的上一节课在 15:00 结束，下一节在 17:00 开始，足以覆盖剩余时段。点击换室，计划变为 15:10 至 16:00。
4. 要演示审批冲突，可先撤销示例答辩，再由两个借用账号分别申请 305 的 14:00 至 15:30 和 15:00 至 16:00。分别批准，冲突方看到重叠的 15:00 至 15:30，申请人可修改原申请后再送审。

课堂演示可下载 `v1.0.0` 源码，在解压目录同样运行 `docker compose up --build`，学生和管理员两个会话即可走通。期末版由管理员直接登记临时用室。演示结束后用 `docker compose down` 停止服务，数据保留在 Docker 卷中。

## 三个值得复现的设计决定

- **学生关注与正式占用分别建模。** 多个学生可以同时关注 305。待审借用也可重叠，批准时才写入占用表。数据库用教室编号和左闭右开时间段实施排斥约束，前一场 15:00 结束，后一场就能在 15:00 开始。[数据约束](backend/app/schema.sql) · [审批实现](backend/app/requests_api.py)
- **推荐理由来自同一份课表。** 先查是否有教室能连续覆盖整个时段；都不能时，再尝试一次换室，并计入五分钟步行。完整服务按当前数据库课表计算。静态版从同一份课程数据出发，随用户的申请、审批与撤销重新计算。两套实现会对照原课表与变更后课表的 192 组时段，逐项核对可用教室、空闲截止时间和换室路线。[时段计算](backend/app/availability.py) · [预览对照测试](web/scripts/check-preview.mjs)
- **一次批准可从故障中恢复。** 占用和待发送事件一起提交，事件记录当时受影响的学生。工作进程按事件和接收人去重。SSE 推送变更版本，学生上线后重新读取数据库里的通知和课表。[事务写入](backend/app/service.py) · [通知投递](backend/app/worker.py) · [实时同步](backend/app/events.py)

## 验证

在 Apple M5、24 GiB 内存、PostgreSQL 17.12 上实际运行了一轮本机 HTTP 突发测试。100 份不同申请同时审批，1 份获批、99 份返回冲突，p95 为 **158.44 毫秒**。30 名学生同时关注均成功。模拟通知进程退出、重启、重复投递后，30 个收件箱各有一条提醒。完整报告记录了数据规模、测量方法与运行环境。[实测报告](docs/benchmark.md) · [原始数据](docs/benchmark.json)

```sh
docker compose exec api python -m unittest discover -s tests -v
docker compose exec api python tests/acceptance.py

npm install --prefix tests
(cd tests && npx playwright install chromium)
node tests/course.cjs
node tests/timeline.cjs
node tests/portfolio.cjs
```

浏览器流程在不同会话中操作学生、借用人和管理员，还会让一个学生会话离线再恢复。并发脚本使用单独创建的临时数据库。

两个版本都在独立的 Debian ARM64 环境通过 Docker Compose 从源码启动。还用迁移前的数据库验证了升级：先向期末版写入一份自习计划和历史提醒，再启动面试版，原记录及关联仍可查询；随后新增的借用申请可以触发提醒，原计划可直接改到 308。

若要重新构建离线作品，安装 Node 24 和 pnpm 11.25.0 后运行：

```sh
pnpm --dir web install --frozen-lockfile
python3 scripts/build_preview.py ./web/dist
```

公开站点在仓库的 **Settings → Pages → Source** 选择 **GitHub Actions**。默认分支的 [Pages 工作流](.github/workflows/pages.yml) 部署后显示访问地址；推送两个版本标签后，[发布工作流](.github/workflows/releases.yml) 为它们建立独立的 Release，并附上互动演示包。
