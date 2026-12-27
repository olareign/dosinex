import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { VideosService } from "./videos.service.js";

@Controller("v1/videos")
export class VideosController {
  constructor(@Inject(VideosService) private readonly videos: VideosService) {}
  @Get() list(@Me() me: Account) {
    return this.videos.list(me);
  }
  @Post() start(@Me() me: Account, @Body() body: unknown) {
    return this.videos.start(me, body);
  }
  @Post("downloads") @HttpCode(200) download(@Me() me: Account, @Body() body: unknown) {
    return this.videos.download(me, body);
  }
  @Post(":id/arrived") @HttpCode(200) arrived(@Me() me: Account, @Param("id") id: string) {
    return this.videos.arrived(me, readId(id));
  }
  @Get(":id/open") open(@Me() me: Account, @Param("id") id: string) {
    return this.videos.open(me, readId(id));
  }
  @Delete(":id") @HttpCode(204) remove(@Me() me: Account, @Param("id") id: string) {
    return this.videos.remove(me, readId(id));
  }
}
