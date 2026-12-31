import {lint} from './utils/index.js'
import stylelint from 'stylelint'
import defaultConfig from '../index.js'

const SAFE_SCSS_EXAMPLE = `
  .Component { float: left; }
`

describe('stylelint-config', () => {
  it('stylelint runs with our config', () => {
    return lint('.uppercase { text-transform: uppercase; }').then(data => {
      expect(data).not.toHaveErrored()
      expect(data).toHaveResultsLength(1)
    })
  })

  it('produces zero warnings with valid css', () => {
    return lint(`
      .selector-x { width: 10%; }
      .selector-y { width: 20%; }
      .selector-z { width: 30%; }
    `).then(data => {
      expect(data).not.toHaveErrored()
      expect(data).toHaveResultsLength(1)
      expect(data).toHaveWarningsLength(0)
    })
  })

  it('generates two warnings with invalid css', () => {
    return lint(`
        .foo {
          width: 10px;
          top: .2em;
          max-width: initial;
        }
      `).then(data => {
      expect(data).toHaveErrored()
      expect(data).toHaveWarningsLength(2)
      expect(data).toHaveWarnings([
        "Please use a primer size variable instead of '.2em'. Consult the primer docs for a suitable replacement. https://primer.style/foundations/primitives/size (primer/spacing)",
        'Disallowed value "initial" for property "max-width" (declaration-property-value-disallowed-list)',
      ])
    })
  })

  it('does not report any deprecations', () => {
    return lint(SAFE_SCSS_EXAMPLE).then(data => {
      expect(data).not.toHaveErrored()
      expect(data).not.toHaveResultsLength(0)
      expect(data).toHaveDeprecationsLength(0)
    })
  })

  it('reports browser compatibility issues with standard stylelint options', async () => {
    const config = {
      ...defaultConfig,
      rules: {
        ...defaultConfig.rules,
        'plugin/browser-compat': [
          true,
          {
            browserslist: ['ie 11'],
            severity: 'warning',
            message: 'Unsupported browser feature',
            url: 'https://example.com/compat',
            reportDisables: true,
            disableFix: true,
          },
        ],
      },
    }
    const result = await lint('.example { display: grid; }', config)
    const warnings = result.results[0].warnings.filter(warning => warning.rule === 'plugin/browser-compat')
    expect(result).not.toHaveErrored()
    expect(result.results[0].invalidOptionWarnings).toHaveLength(0)
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({
      severity: 'warning',
      text: 'Unsupported browser feature (plugin/browser-compat)',
      url: 'https://example.com/compat',
    })

    config.rules['plugin/browser-compat'][1].allow = {partialImplementation: true}
    const allowed = await lint('.example { display: grid; }', config)
    expect(allowed.results[0].warnings.filter(warning => warning.rule === 'plugin/browser-compat')).toHaveLength(0)
  })

  it('still rejects invalid browser compatibility options', async () => {
    const config = {
      ...defaultConfig,
      rules: {...defaultConfig.rules, 'plugin/browser-compat': [true, {unexpected: true}]},
    }
    const result = await lint('.example { display: grid; }', config)
    expect(result.results[0].invalidOptionWarnings).toHaveLength(1)
  })

  it('runs the compatibility rule through the CommonJS build', async () => {
    const result = await stylelint.lint({
      code: '.example { text-transform: uppercase; }',
      configFile: './.stylelintrc.json',
    })
    expect(result).not.toHaveErrored()
    expect(result.results[0].invalidOptionWarnings).toHaveLength(0)
  })

  it('resolves css files correctly', async () => {
    const config = await stylelint.resolveConfig('./__fixtures__/good/example.css')
    expect(config).not.toHaveProperty('customSyntax')
  })

  it('resolves tsx files correctly', async () => {
    const config = await stylelint.resolveConfig('./__fixtures__/good/example.tsx')
    expect(config).toHaveProperty('customSyntax', 'postcss-styled-syntax')
  })

  it('resolves scss files correctly', async () => {
    const config = await stylelint.resolveConfig('./__fixtures__/good/example.scss')
    expect(config).toHaveProperty('customSyntax', 'postcss-scss')
  })

  it('accepts PostCSS mixin preludes while validating standard at-rules', async () => {
    const result = await lint(
      '@mixin minTouchTarget 48px, 48px; @define-mixin example $size: 48px {} @media blah blah {}',
      undefined,
      {codeFilename: 'example.pcss'},
    )
    const warnings = result.results[0].warnings.filter(warning => warning.rule === 'at-rule-prelude-no-invalid')
    expect(warnings).toHaveLength(1)
    expect(warnings[0].text).toContain('@media')
  })
})
