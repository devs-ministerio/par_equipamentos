import { z } from "zod";

/** Schemas de VALIDAÇÃO de form (React Hook Form + zodResolver) -- diferente
 * dos schemas de RESPOSTA de API em services/monitoramento.ts. Um por form
 * de MonitoramentoInterno (login, cadastro interno, criar ação, enviar
 * evento), espelhando exatamente as regras que já existiam via atributos
 * HTML (`required`, `type="email"`) antes da migração -- não é validação
 * nova, só a mesma regra expressa em zod. */

export const loginSchema = z.object({
  email: z.string().min(1, "Informe o email.").email("Email inválido."),
  senha: z.string().min(1, "Informe a senha."),
});
export type LoginFormValues = z.infer<typeof loginSchema>;

export const cadastroInternoSchema = z.object({
  tecnicoTitular: z.string().min(1, "Selecione o técnico titular responsável."),
  tecnicoSuplente: z.string().optional(),
  nivelMonitoramento: z.string().optional(),
  tipologia: z.string().optional(),
  modalidadeOnco: z.string().optional(),
  responsavelExecucaoNome: z.string().optional(),
  responsavelExecucaoContato: z.string().optional(),
  // Só habilitado no modo "editar CNES" (Plan Mode monitoramento-evolucao
  // 2026-09-19) -- mesmo form de "Editar cadastro", com os demais campos
  // desabilitados quando `somenteCnes` está ativo. Ver
  // monitoramento-interno-form-cadastro.tsx.
  cnes: z.string().optional(),
});
export type CadastroInternoFormValues = z.infer<typeof cadastroInternoSchema>;

export const criarAcaoSchema = z.object({
  descricao: z.string().trim().min(1, "Descreva o que precisa ser feito."),
  dataPrevista: z.string().optional(),
  responsavel: z.string().optional(),
});
export type CriarAcaoFormValues = z.infer<typeof criarAcaoSchema>;

export const enviarEventoSchema = z.object({
  marcoId: z.string().min(1, "Selecione o marco."),
  // Obrigatório quando o marco escolhido não é de fase geral (validação
  // final fica a cargo do backend; aqui só evita round-trip óbvio).
  faseGeralId: z.string().optional(),
  dataOcorrencia: z.string().optional(),
  dataPrevista: z.string().optional(),
  statusRegulatorio: z.string().optional(),
  numeroDocumento: z.string().optional(),
  dataValidade: z.string().optional(),
  observacao: z.string().optional(),
  equipamentoMarca: z.string().optional(),
  equipamentoModelo: z.string().optional(),
  equipamentoNumeroSerie: z.string().optional(),
  equipamentoVidaUtilAnos: z.string().optional(),
  confirmarInauguracao: z.boolean().optional(),
});
export type EnviarEventoFormValues = z.infer<typeof enviarEventoSchema>;

export const motivoExclusaoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, "Explique o motivo da exclusão (mínimo 3 caracteres).")
    .max(500),
});
export type MotivoExclusaoFormValues = z.infer<typeof motivoExclusaoSchema>;

export const confirmarRepasseSchema = z.object({
  tipo: z.enum(["integral", "parcial"], {
    message: "Informe se o repasse foi integral ou parcial.",
  }),
  justificativa: z
    .string()
    .trim()
    .max(1000, "Máximo de 1000 caracteres.")
    .optional(),
});
export type ConfirmarRepasseFormValues = z.infer<typeof confirmarRepasseSchema>;

export const motivoUnidadeSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, "Informe o motivo (mínimo 5 caracteres).")
    .max(1000, "Máximo de 1000 caracteres."),
});
export type MotivoUnidadeFormValues = z.infer<typeof motivoUnidadeSchema>;

export const previsaoEntregaSchema = z.object({
  dataPrevista: z.string().min(1, "Informe a data prevista."),
  motivo: z.string().trim().max(1000, "Máximo de 1000 caracteres.").optional(),
});
export type PrevisaoEntregaFormValues = z.infer<typeof previsaoEntregaSchema>;

const TIPOS_CNEN = ["cnen_scra", "cnen_licenca"];

export const documentoSchema = z
  .object({
    tipo: z.enum(
      [
        "nota_fiscal",
        "ordem_servico",
        "trp",
        "trd",
        "cnen_scra",
        "cnen_licenca",
      ],
      { message: "Escolha o tipo do documento." },
    ),
    numero: z.string().trim().max(100, "Máximo de 100 caracteres.").optional(),
    dataDocumento: z.string().min(1, "Informe a data do documento."),
    status: z.string().optional(),
    dataValidade: z.string().optional(),
    observacao: z
      .string()
      .trim()
      .max(1000, "Máximo de 1000 caracteres.")
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.status && !TIPOS_CNEN.includes(v.tipo)) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "O status só vale para documentos da ANSN.",
      });
    }
    if (v.dataValidade && v.tipo !== "cnen_licenca") {
      ctx.addIssue({
        code: "custom",
        path: ["dataValidade"],
        message: "A validade só vale para a licença de operação.",
      });
    }
  });
export type DocumentoFormValues = z.infer<typeof documentoSchema>;

/** A justificativa é obrigatória quando a conclusão não é integral, e a data da inauguração quando ela está prevista. */
export function criarConclusaoSchema(
  exigeJustificativa: boolean,
  exigeInauguracao = false,
) {
  return z
    .object({
      dataConclusao: z.string().min(1, "Informe a data da conclusão."),
      dataInauguracao: z.string().optional(),
      justificativa: z
        .string()
        .trim()
        .max(1000, "Máximo de 1000 caracteres.")
        .optional(),
    })
    .superRefine((v, ctx) => {
      if (exigeInauguracao && !v.dataInauguracao) {
        ctx.addIssue({
          code: "custom",
          path: ["dataInauguracao"],
          message:
            "Informe a data da inauguração: ela está prevista e precisa ser confirmada para concluir.",
        });
      }
      if (v.dataInauguracao && v.dataConclusao) {
        if (v.dataInauguracao > new Date().toISOString().slice(0, 10)) {
          ctx.addIssue({
            code: "custom",
            path: ["dataInauguracao"],
            message: "A inauguração não pode estar no futuro.",
          });
        } else if (v.dataInauguracao > v.dataConclusao) {
          ctx.addIssue({
            code: "custom",
            path: ["dataInauguracao"],
            message: "A inauguração não pode ser depois da conclusão.",
          });
        }
      }
      if (exigeJustificativa && !v.justificativa) {
        ctx.addIssue({
          code: "custom",
          path: ["justificativa"],
          message: "Informe a justificativa: a conclusão não é integral.",
        });
      }
    });
}
export type ConclusaoFormValues = z.infer<
  ReturnType<typeof criarConclusaoSchema>
>;
