// Termos de uso, política de privacidade e contrato de tratamento de dados (Configurações e cadastro).
// Ao mudar o texto, suba TERMOS_VERSAO: a versão aceita fica gravada na igreja.
// Revisão jurídica pendente (docs/LGPD.md, itens ⚖).
export const TERMOS_VERSAO = "2026-12-31";

// E-mail do encarregado de dados (DPO). Enquanto não houver, o contato é pelo suporte do sistema.
const CONTATO = process.env.NEXT_PUBLIC_CONTATO_PRIVACIDADE;

export function TermosConteudo() {
  return (
    <>
      <p><small>Versão {TERMOS_VERSAO}</small></p>

      <h3>1. Quem é quem</h3>
      <p>A <b>igreja</b> que se cadastra é a <b>controladora</b> dos dados de membros, visitantes e contribuições: ela decide o que cadastrar, para quê e por quanto tempo. O <b>Ceifeiro</b> é o <b>operador</b>: guarda e processa esses dados em nome da igreja, só para prestar o serviço. Para os dados da conta de quem usa o sistema (pastores e ceifeiros), o Ceifeiro é o controlador.</p>

      <h3>2. Dados tratados e para quê</h3>
      <p><b>Conta de usuário</b> (nome, e-mail, nascimento, cargo e senha guardada de forma irreversível): para dar acesso ao sistema, com base na execução do contrato.</p>
      <p><b>Membros e visitantes</b> (nome, celular, nascimento, departamento, vínculo com a igreja, batismo, cargo ministerial e situação no rol, se é novo convertido ou cristão, igreja de origem): para a administração da igreja, como cadastro, aniversariantes, carteirinha e acompanhamento de visitantes. Como esses dados revelam convicção religiosa, são <b>dados sensíveis</b>: a igreja deve colher o consentimento de cada pessoa (e de um dos pais ou responsável, para menores de 12 anos) e registrá-lo no cadastro.</p>
      <p><b>Contribuições</b> (valor, data, categoria e contribuinte): para a prestação de contas da igreja, recibos e informes anuais.</p>
      <p><b>Assinatura</b> (nome, e-mail e documento do responsável pela igreja): para a cobrança do plano.</p>
      <p>O sistema usa só o cookie de sessão, necessário para o login. Não há rastreadores nem publicidade, e os dados não são vendidos nem usados para outro fim.</p>

      <h3>3. Com quem os dados são compartilhados</h3>
      <p>Só com os fornecedores necessários para o serviço funcionar, que tratam os dados conforme as instruções do Ceifeiro:</p>
      <ul>
        <li>hospedagem do servidor, no Brasil ou no exterior;</li>
        <li>armazenamento dos backups, que saem do servidor já criptografados e podem ficar no exterior (LGPD, art. 33);</li>
        <li>envio de e-mails do sistema (recuperação de senha e convites);</li>
        <li>Asaas, para a cobrança da assinatura.</li>
      </ul>
      <p><b>Entre igrejas da mesma rede</b>, o pastor da matriz vê o cadastro da filial, o nome do pastor e os totais dela: quantas pessoas, visitantes e atividades, e as entradas e saídas por mês e por categoria. Não vê lançamentos, descrições nem o nome de membros, visitantes e contribuintes.</p>
      <p>Recibos e informes enviados pelo WhatsApp saem do celular de quem envia, pela conta dele. Antes de enviar, confira o número: o texto leva valores de contribuição.</p>
      <p>Os dados também podem ser entregues a autoridades quando a lei obrigar.</p>

      <h3>4. Por quanto tempo</h3>
      <ul>
        <li>Membros e contribuições: enquanto a igreja usar o sistema, ou até a igreja apagar.</li>
        <li>Visitantes: apagados automaticamente 24 meses depois da última visita.</li>
        <li>Relatos de problema: 12 meses. Registro de atividades: 24 meses.</li>
        <li>Conta encerrada: os dados saem do sistema na hora e somem dos backups em até 60 dias.</li>
      </ul>

      <h3>5. Segurança</h3>
      <p>Acesso separado por igreja e por cargo (o financeiro é só para pastores), senhas com hash, backups criptografados e um registro das atividades com dados pessoais (exportações, exclusões e importações), que os pastores veem em Configurações. Se houver um incidente que possa trazer risco aos titulares, o Ceifeiro avisa as igrejas afetadas e a ANPD.</p>

      <h3>6. Direitos dos titulares</h3>
      <p>Membros e visitantes fazem pedidos (acesso, correção, cópia dos dados, exclusão, revogação do consentimento) à <b>igreja</b>. No sistema, a igreja corrige e exclui o cadastro e baixa uma planilha com todos os dados do membro. O Ceifeiro ajuda a igreja a atender esses pedidos.</p>
      <p>Usuários corrigem os próprios dados e excluem a conta em Configurações.</p>

      <h3>7. Contrato de tratamento de dados (igreja e Ceifeiro)</h3>
      <p>Ao cadastrar a igreja, o pastor responsável, em nome dela, contrata o Ceifeiro como operador e concorda que:</p>
      <ul>
        <li>o Ceifeiro trata os dados só para prestar o serviço e conforme as instruções da igreja dadas pelo sistema;</li>
        <li>a igreja é responsável pela base legal do cadastro, inclusive por colher e registrar o consentimento dos membros, visitantes e responsáveis por menores;</li>
        <li>quem tem acesso aos dados no Ceifeiro guarda sigilo;</li>
        <li>o Ceifeiro avisa a igreja sobre incidentes de segurança e ajuda nos pedidos dos titulares e da ANPD;</li>
        <li>ao fim do contrato, a igreja pode exportar seus dados antes de encerrar a conta, e o Ceifeiro apaga o restante, inclusive dos backups, no prazo acima.</li>
      </ul>

      <h3>8. Contato</h3>
      <p>{CONTATO
        ? <>Dúvidas sobre privacidade e pedidos ao encarregado de dados: <a href={`mailto:${CONTATO}`}>{CONTATO}</a>.</>
        : <>Dúvidas sobre privacidade: use “Reportar problema” em Configurações.</>}</p>

      <h3>9. Mudanças</h3>
      <p>Se estes termos mudarem, a nova versão aparece aqui, com outra data de versão.</p>
    </>
  );
}
