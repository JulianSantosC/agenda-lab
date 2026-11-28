import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ApiModule } from "../src/api.module";
import { BaseDeDatos } from "../src/infraestructura/base-de-datos/base-de-datos.service";

describe("Salud de la API", () => {
  const comprobarConexion = jest.fn<Promise<void>, []>();
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ApiModule] })
      .overrideProvider(BaseDeDatos)
      .useValue({ comprobarConexion })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => comprobarConexion.mockReset());
  afterAll(async () => app?.close());

  it("informa que la API responde sin consultar la base de datos", async () => {
    await request(app.getHttpServer()).get("/salud").expect(200, { estado: "ok" });
    expect(comprobarConexion).not.toHaveBeenCalled();
  });

  it("informa que la API está lista cuando PostgreSQL responde", async () => {
    comprobarConexion.mockResolvedValue(undefined);
    await request(app.getHttpServer()).get("/salud/listo").expect(200, { estado: "listo" });
  });

  it("devuelve 503 sin revelar detalles de conexión cuando PostgreSQL falla", async () => {
    comprobarConexion.mockRejectedValue(new Error("Detalle de conexión ficticio"));
    await request(app.getHttpServer()).get("/salud/listo").expect(503, {
      statusCode: 503,
      message: "PostgreSQL no está disponible.",
      error: "Service Unavailable",
    });
  });
});
