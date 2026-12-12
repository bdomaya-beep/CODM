Shader "PixelOps/HoloReticle"
{
    Properties
    {
        _ReticleTex ("Reticle Texture", 2D) = "white" {}
        [Toggle] _UseTexture ("Use Reticle Texture", Float) = 0
        [HDR] _ReticleColor ("Reticle Color", Color) = (1.0, 0.22, 0.16, 1.0)
        _EmissionIntensity ("Emission Intensity", Range(0.5, 8.0)) = 2.6
        _ParallaxDepth ("Parallax Depth", Range(0.0, 2.0)) = 0.35
        _ReticleScale ("Reticle Scale", Range(0.25, 4.0)) = 1.0
        [Enum(RedDot, 0, DotCircle, 1, MythicOpenFrame, 2)] _ReticleStyle ("Procedural Reticle Style", Float) = 2
        _PixelSteps ("Pixel Quantization Steps", Range(0, 64)) = 32
        _EdgeFade ("Sight Rim Fade", Range(0.01, 0.25)) = 0.06

        [Header(Stencil Masking)]
        _StencilRef ("Stencil Ref", Int) = 1
        [Enum(UnityEngine.Rendering.CompareFunction)] _StencilComp ("Stencil Comparison", Float) = 8
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
            "IgnoreProjector" = "True"
        }

        Pass
        {
            Name "HoloReticleForward"
            Tags { "LightMode" = "UniversalForward" }

            Stencil
            {
                Ref [_StencilRef]
                Comp [_StencilComp]
                Pass Keep
            }

            Blend SrcAlpha One
            ZWrite Off
            Cull Back

            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_ReticleTex);
            SAMPLER(sampler_ReticleTex);

            CBUFFER_START(UnityPerMaterial)
                float4 _ReticleTex_ST;
                half4 _ReticleColor;
                half _UseTexture;
                half _EmissionIntensity;
                half _ParallaxDepth;
                half _ReticleScale;
                half _ReticleStyle;
                half _PixelSteps;
                half _EdgeFade;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float4 tangentOS  : TANGENT;
                float2 uv         : TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv         : TEXCOORD0;
                half3 viewDirTS   : TEXCOORD1;
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Varyings Vert(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(OUT);

                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS, IN.tangentOS);

                OUT.positionCS = posInputs.positionCS;
                OUT.uv = TRANSFORM_TEX(IN.uv, _ReticleTex);

                float3 viewDirWS = GetWorldSpaceNormalizeViewDir(posInputs.positionWS);
                OUT.viewDirTS = half3(
                    dot(viewDirWS, normInputs.tangentWS),
                    dot(viewDirWS, normInputs.bitangentWS),
                    dot(viewDirWS, normInputs.normalWS)
                );

                return OUT;
            }

            half EvaluateProceduralReticle(float2 uv, half style)
            {
                float2 p = uv - 0.5;
                float2 ap = abs(p);
                float r = length(p);

                // Style 0: Crisp 1x Red Dot
                if (style < (half)0.5)
                {
                    return (r <= 0.044) ? (half)1.0 : (half)0.0;
                }

                // Style 1: Holographic Dot + Outer Ring + 4 Cardinal Ticks
                if (style < (half)1.5)
                {
                    half dotMask = (r <= 0.036) ? (half)1.0 : (half)0.0;
                    half ringMask = (abs(r - 0.215) <= 0.020) ? (half)0.85 : (half)0.0;
                    half hTick = (ap.y <= 0.016 && ap.x >= 0.23 && ap.x <= 0.34) ? (half)0.9 : (half)0.0;
                    half vTick = (ap.x <= 0.016 && ap.y >= 0.23 && ap.y <= 0.34) ? (half)0.9 : (half)0.0;
                    return max(max(dotMask, ringMask), max(hTick, vTick));
                }

                // Style 2: Mythic Open-Frame Holographic Brackets + Center Pip + Range Ticks
                half centerPip = (r <= 0.034) ? (half)1.0 : (half)0.0;

                half cornerVert = (ap.x >= 0.24 && ap.x <= 0.285 && ap.y >= 0.14 && ap.y <= 0.285) ? (half)0.9 : (half)0.0;
                half cornerHorz = (ap.y >= 0.24 && ap.y <= 0.285 && ap.x >= 0.14 && ap.x <= 0.285) ? (half)0.9 : (half)0.0;
                half sideWings  = (ap.y <= 0.016 && ap.x >= 0.11 && ap.x <= 0.20) ? (half)0.75 : (half)0.0;
                half lowerDrop  = (ap.x <= 0.016 && p.y <= -0.10 && p.y >= -0.22) ? (half)0.70 : (half)0.0;

                return max(max(centerPip, max(cornerVert, cornerHorz)), max(sideWings, lowerDrop));
            }

            half4 Frag(Varyings IN) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(IN);

                // Smooth sight-glass rim fade so hologram vanishes cleanly before lens borders
                float2 edgeDist = min(IN.uv, 1.0 - IN.uv);
                half rimMask = (half)smoothstep(0.0, max((float)_EdgeFade, 0.005), min(edgeDist.x, edgeDist.y));

                // Tangent-space infinite-focus parallax projection
                half3 vTS = normalize(IN.viewDirTS);
                half vz = max(abs(vTS.z), (half)0.18);
                float2 parallaxOffset = (float2(vTS.x, vTS.y) / (float)vz) * (float)_ParallaxDepth;

                float2 reticleUV = (IN.uv - 0.5 - parallaxOffset) * (float)_ReticleScale + 0.5;

                // Clip cleanly outside [0, 1] so texture/reticle never tiles or wraps across glass
                if (reticleUV.x < 0.0 || reticleUV.x > 1.0 || reticleUV.y < 0.0 || reticleUV.y > 1.0)
                {
                    discard;
                }

                // Optional pixel-grid quantization for crisp Pixel Ops aesthetic
                float2 sampleUV = reticleUV;
                if (_PixelSteps >= (half)4.0)
                {
                    float steps = (float)_PixelSteps;
                    sampleUV = (floor(reticleUV * steps) + 0.5) / steps;
                }

                half reticleMask;
                half3 tintRGB = _ReticleColor.rgb;
                if (_UseTexture > (half)0.5)
                {
                    half4 texSample = SAMPLE_TEXTURE2D(_ReticleTex, sampler_ReticleTex, sampleUV);
                    reticleMask = texSample.a * max(texSample.r, max(texSample.g, texSample.b));
                    tintRGB *= texSample.rgb;
                }
                else
                {
                    reticleMask = EvaluateProceduralReticle(sampleUV, _ReticleStyle);
                }

                half finalAlpha = saturate(reticleMask * _ReticleColor.a * rimMask);
                clip(finalAlpha - (half)0.005);

                half3 finalRGB = tintRGB * _EmissionIntensity;
                return half4(finalRGB, finalAlpha);
            }
            ENDHLSL
        }
    }

    FallBack Off
}
