Shader "PixelOps/PixelMythicWeapon"
{
    Properties
    {
        [Header(Base Surface)]
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)

        [Header(Stylized Lighting)]
        _ShadowTint ("Shadow Tint", Color) = (0.29, 0.36, 0.49, 1)
        _ShadowThreshold ("Shadow Threshold", Range(-1.0, 1.0)) = 0.08
        _ShadowSmoothness ("Shadow Smoothness", Range(0.005, 0.5)) = 0.12
        _AmbientStrength ("Ambient Strength", Range(0.0, 1.0)) = 0.30

        [Header(Pixel Metallic Specular)]
        _MetallicSpecColor ("Metallic Spec Color", Color) = (0.95, 0.97, 1.0, 1)
        _SpecPower ("Specular Power", Range(4.0, 128.0)) = 32.0
        _SpecIntensity ("Specular Intensity", Range(0.0, 2.5)) = 0.55

        [Header(Fresnel Rim)]
        _RimColor ("Rim Color", Color) = (0.76, 0.90, 1.0, 1)
        _RimPower ("Rim Power", Range(0.5, 8.0)) = 3.2
        _RimIntensity ("Rim Intensity", Range(0.0, 2.5)) = 0.45

        [Header(Reactive Mythic Emission)]
        _EmissionMap ("Emission Map", 2D) = "white" {}
        [HDR] _EmissionColor ("Emission Color", Color) = (0.20, 0.85, 1.0, 1)
        _EmissionIntensity ("Emission Intensity", Range(0.0, 10.0)) = 0.5
        _FlowSpeed ("Emission Flow Speed (XY)", Vector) = (0.0, 0.35, 0.0, 0.0)
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "Queue" = "Geometry"
            "RenderPipeline" = "UniversalPipeline"
        }

        HLSLINCLUDE
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            TEXTURE2D(_EmissionMap);
            SAMPLER(sampler_EmissionMap);

            // Identical CBUFFER across Forward, ShadowCaster, and DepthOnly for full SRP Batcher support
            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                float4 _EmissionMap_ST;
                half4 _BaseColor;
                half4 _ShadowTint;
                half _ShadowThreshold;
                half _ShadowSmoothness;
                half _AmbientStrength;
                half4 _MetallicSpecColor;
                half _SpecPower;
                half _SpecIntensity;
                half4 _RimColor;
                half _RimPower;
                half _RimIntensity;
                half4 _EmissionColor;
                half _EmissionIntensity;
                float4 _FlowSpeed;
            CBUFFER_END
        ENDHLSL

        // ---------------------------------------------------------------------
        // Pass 1: Universal Forward Lit (Stylized Pixel-Metallic + Reactive Emission)
        // ---------------------------------------------------------------------
        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            Cull Back
            ZWrite On
            ZTest LEqual

            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex VertForward
            #pragma fragment FragForward

            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fog
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float2 uv         : TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS  : SV_POSITION;
                float2 baseUV      : TEXCOORD0;
                float2 emissionUV  : TEXCOORD1;
                float3 positionWS  : TEXCOORD2;
                half3 normalWS     : TEXCOORD3;
                half fogFactor     : TEXCOORD4;
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Varyings VertForward(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(OUT);

                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS);

                OUT.positionCS = posInputs.positionCS;
                OUT.positionWS = posInputs.positionWS;
                OUT.normalWS = (half3)normInputs.normalWS;
                OUT.baseUV = TRANSFORM_TEX(IN.uv, _BaseMap);
                OUT.emissionUV = TRANSFORM_TEX(IN.uv, _EmissionMap);
                OUT.fogFactor = (half)ComputeFogFactor(posInputs.positionCS.z);

                return OUT;
            }

            half4 FragForward(Varyings IN) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(IN);

                half3 N = normalize(IN.normalWS);
                half3 V = (half3)GetWorldSpaceNormalizeViewDir(IN.positionWS);

                half4 baseSample = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.baseUV);
                half3 albedo = baseSample.rgb * _BaseColor.rgb;

                // Main directional light + URP shadows
                float4 shadowCoord = TransformWorldToShadowCoord(IN.positionWS);
                Light mainLight = GetMainLight(shadowCoord);
                half3 L = (half3)mainLight.direction;

                half ndotl = dot(N, L);
                half rampLo = _ShadowThreshold - _ShadowSmoothness;
                half rampHi = _ShadowThreshold + _ShadowSmoothness;
                half litRamp = smoothstep(rampLo, rampHi, ndotl) * (half)mainLight.shadowAttenuation;

                half3 shadowCol = albedo * _ShadowTint.rgb;
                half3 litCol = albedo * (half3)mainLight.color;
                half3 diffuse = lerp(shadowCol, litCol, litRamp);

                // Crisp pixel-metallic Blinn-Phong specular sheen
                half3 H = normalize(L + V);
                half ndoth = max(dot(N, H), (half)0.0);
                half rawSpec = pow(max(ndoth, (half)0.0001), _SpecPower);
                half stylizedSpec = lerp(rawSpec, smoothstep((half)0.32, (half)0.54, rawSpec), (half)0.65);
                half3 specular = _MetallicSpecColor.rgb * stylizedSpec * _SpecIntensity * litRamp * (half3)mainLight.color;

                // Ambient SH lift
                half3 ambient = (half3)SampleSH(N) * albedo * _AmbientStrength;

                // Optional additional lights (muzzle flash point lights, studio rim lights)
                half3 addLighting = (half3)0.0;
                #ifdef _ADDITIONAL_LIGHTS
                    uint lightCount = GetAdditionalLightsCount();
                    for (uint li = 0u; li < lightCount; ++li)
                    {
                        Light addLight = GetAdditionalLight(li, IN.positionWS);
                        half addNdotL = saturate(dot(N, (half3)addLight.direction));
                        half atten = (half)(addLight.distanceAttenuation * addLight.shadowAttenuation);
                        addLighting += albedo * (half3)addLight.color * addNdotL * atten;
                    }
                #endif

                // Crisp Fresnel rim light
                half ndotv = max(dot(N, V), (half)0.0);
                half fresnel = pow(max((half)1.0 - ndotv, (half)0.0001), _RimPower) * _RimIntensity;
                half3 rim = _RimColor.rgb * fresnel;

                // Reactive scrolling Mythic emission veins (driven dynamically via MaterialPropertyBlock)
                float2 flowUV = IN.emissionUV + _FlowSpeed.xy * _Time.y;
                half3 emissionMask = SAMPLE_TEXTURE2D(_EmissionMap, sampler_EmissionMap, flowUV).rgb;
                half3 emission = emissionMask * _EmissionColor.rgb * _EmissionIntensity;

                half3 finalColor = diffuse + specular + ambient + addLighting + rim + emission;
                finalColor = MixFog(finalColor, IN.fogFactor);

                return half4(finalColor, (half)1.0);
            }
            ENDHLSL
        }

        // ---------------------------------------------------------------------
        // Pass 2: ShadowCaster (URP 17 Directional & Punctual Shadow Support)
        // ---------------------------------------------------------------------
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }

            ZWrite On
            ZTest LEqual
            ColorMask 0
            Cull Back

            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex VertShadow
            #pragma fragment FragShadow
            #pragma multi_compile_instancing
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"

            float3 _LightDirection;
            float3 _LightPosition;

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Varyings VertShadow(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(OUT);

                float3 positionWS = TransformObjectToWorld(IN.positionOS.xyz);
                float3 normalWS = TransformObjectToWorldNormal(IN.normalOS);

                #if _CASTING_PUNCTUAL_LIGHT_SHADOW
                    float3 lightDirWS = normalize(_LightPosition - positionWS);
                #else
                    float3 lightDirWS = _LightDirection;
                #endif

                float4 positionCS = TransformWorldToHClip(ApplyShadowBias(positionWS, normalWS, lightDirWS));
                #if UNITY_REVERSED_Z
                    positionCS.z = min(positionCS.z, positionCS.w * UNITY_NEAR_CLIP_VALUE);
                #else
                    positionCS.z = max(positionCS.z, positionCS.w * UNITY_NEAR_CLIP_VALUE);
                #endif

                OUT.positionCS = positionCS;
                return OUT;
            }

            half4 FragShadow(Varyings IN) : SV_Target
            {
                return 0;
            }
            ENDHLSL
        }

        // ---------------------------------------------------------------------
        // Pass 3: DepthOnly
        // ---------------------------------------------------------------------
        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }

            ZWrite On
            ColorMask R
            Cull Back

            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex VertDepth
            #pragma fragment FragDepth
            #pragma multi_compile_instancing

            struct Attributes
            {
                float4 positionOS : POSITION;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Varyings VertDepth(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(OUT);

                OUT.positionCS = TransformObjectToHClip(IN.positionOS.xyz);
                return OUT;
            }

            half4 FragDepth(Varyings IN) : SV_Target
            {
                return 0;
            }
            ENDHLSL
        }
    }

    Fallback "Universal Render Pipeline/Simple Lit"
}
