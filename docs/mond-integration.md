# Integração Mond

O layout do relógio usa as posições, tamanhos e espaçamento de `Clock/Clock.ini` do [Mond Enhanced Suite](https://github.com/danielcrumpler/Mond), commit `5cb9fb93b452d93d6964362aa794b1caa958ccfe`. O projeto credita o design original a Connect-R e as alterações a Daniel Crumpler. A licença MIT do projeto está em `src/desktop/fonts/NOTICE-Mond.txt`.

O dia usa Anurati quando disponível. A data e a hora usam Quicksand, distribuída pelo Google Fonts sob a licença OFL incluída em `src/desktop/fonts/OFL-Quicksand.txt`. O player, clima e lixeira têm apresentações adaptadas ao Glasswave e usam seus próprios serviços. A contagem de inscritos do YouTube não foi portada.

Anurati e Aquatico têm condições de licença próprias. Para usar uma cópia licenciada, abra **Preferências → Área de trabalho → Adicionar fonte licenciada do Mond**. O arquivo fica no perfil local do usuário. Sem Anurati, o dia usa uma fonte de sistema e a aparência das letras difere do original. Consulte o [autor da Anurati](https://troisieme-type.com/anurati-pro) e o [autor da Aquatico](https://andrewherndon.gumroad.com/l/Aquaticoweb) para licenças de software.

## Revisão dos arquivos externos

Foi realizada uma leitura dos arquivos INI, INC e Lua e uma verificação personalizada do Microsoft Defender na cópia do repositório. O Defender concluiu a verificação e não apresentou detecções associadas à pasta consultada. O executável `RainRGB4.exe` não foi executado nem incluído. Ele não tem assinatura Authenticode e seu arquivo de instruções declara uma licença própria CC BY-NC-SA. Os plugins do Rainmeter também não foram incluídos.

A verificação não demonstra ausência de malware. A integração usa código do Glasswave e a fonte Quicksand obtida do repositório oficial do Google Fonts.
