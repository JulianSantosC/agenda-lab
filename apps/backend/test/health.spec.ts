import { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ApiModule } from "../src/api.module";
import { DatabaseService } from "../src/infrastructure/database/database.service";

describe("API startup and routing", () => {
  const checkConnection = jest.fn<Promise<void>, []>();
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ApiModule] })
      .overrideProvider(DatabaseService)
      .useValue({ checkConnection })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => checkConnection.mockReset());
  afterAll(async () => app?.close());

  it("registers protected activity management routes", async () => {
    const api = request(app.getHttpServer());
    const path = "/laboratories/1/activities";
    await api.get(path).expect(401);
    const { paths } = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle("AgendaLab").setVersion("1").build());
    expect(paths["/laboratories/{laboratoryId}/activities"]).toEqual(expect.objectContaining({
      get: expect.any(Object),
      post: expect.any(Object),
    }));
    expect(paths["/laboratories/{laboratoryId}/activities/{activityId}"]?.patch).toBeDefined();
    expect(checkConnection).not.toHaveBeenCalled();
  });

  it("reports liveness without checking the database", async () => {
    await request(app.getHttpServer()).get("/health").expect(200, { status: "ok" });
    expect(checkConnection).not.toHaveBeenCalled();
  });

  it("reports readiness when PostgreSQL responds", async () => {
    checkConnection.mockResolvedValue(undefined);
    await request(app.getHttpServer()).get("/health/ready").expect(200, { status: "ready" });
  });

  it("returns 503 without exposing connection details when PostgreSQL fails", async () => {
    checkConnection.mockRejectedValue(new Error("Mock database connection error"));
    await request(app.getHttpServer()).get("/health/ready").expect(503, {
      statusCode: 503,
      message: "PostgreSQL is unavailable.",
      error: "Service Unavailable",
    });
  });
});
