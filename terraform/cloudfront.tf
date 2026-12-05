# ------------------------------------------------------------------------------
# CloudFront Origin Access Control (Native SigV4a for S3 MRAP)
# ------------------------------------------------------------------------------

resource "aws_cloudfront_origin_access_control" "mrap_oac" {
  name                              = "${local.domain_slug}-mrap-oac"
  description                       = "Native SigV4a Origin Access Control for S3 Multi-Region Access Point"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4a"
}

# ------------------------------------------------------------------------------
# CloudFront Function: MTA-STS Routing, Canonical 301 Redirects & Directory Index Rewriting
# ------------------------------------------------------------------------------

resource "aws_cloudfront_function" "directory_index" {
  name    = "${local.domain_slug}-directory-index"
  runtime = "cloudfront-js-2.0"
  comment = "Routes mta-sts, 301-redirects apex & non-canonical paths to www/, and rewrites directories to /index.html"
  publish = true

  code = <<-EOF
    function buildQueryString(querystring) {
      var qs = [];
      for (var key in querystring) {
        if (querystring[key].multiValue) {
          querystring[key].multiValue.forEach(function (mv) {
            qs.push(mv.value ? key + '=' + mv.value : key);
          });
        } else {
          qs.push(querystring[key].value ? key + '=' + querystring[key].value : key);
        }
      }
      return qs.length ? '?' + qs.join('&') : '';
    }

    function handler(event) {
      var request = event.request;
      var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';
      var domain = '${lower(var.environment_domain)}';
      var mtaStsHost = 'mta-sts.' + domain;

      // RFC 8461 MTA-STS policy host: serve /.well-known/mta-sts.txt directly with zero redirects,
      // and return 404 (noindex) for all other paths on mta-sts.<domain>.
      if (host === mtaStsHost) {
        if (request.uri === '/.well-known/mta-sts.txt') {
          return request;
        }
        return {
          statusCode: 404,
          statusDescription: 'Not Found',
          headers: {
            'content-type': { value: 'text/plain; charset=utf-8' },
            'cache-control': { value: 'public, max-age=300' },
            'x-robots-tag': { value: 'noindex' }
          }
        };
      }

      var uri = request.uri;
      var lastSegment = uri.split('/').pop();
      var canonicalUri = uri;

      // Normalize explicit /index.html and extensionless directory paths to trailing-slash URLs
      if (canonicalUri.endsWith('/index.html')) {
        canonicalUri = canonicalUri.slice(0, -10);
      } else if (!canonicalUri.endsWith('/') && !lastSegment.includes('.')) {
        canonicalUri += '/';
      }

      // Single-hop 301 Redirect for apex domain, missing trailing slash, or explicit /index.html
      if (host === domain || canonicalUri !== uri) {
        var location = 'https://www.' + domain + canonicalUri + buildQueryString(request.querystring);
        return {
          statusCode: 301,
          statusDescription: 'Moved Permanently',
          headers: {
            'location': { value: location },
            'cache-control': { value: 'public, max-age=86400' }
          }
        };
      }

      if (uri.endsWith('/')) {
        request.uri += 'index.html';
      }

      return request;
    }
  EOF
}

# AWS Managed Cache Policy: CachingOptimized (658327ea-f89d-4fab-a63d-7e88639e58f6)
data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized"
}

# AWS Managed Response Headers Policy: SecurityHeadersPolicy (67f7725c-6f97-4210-82d7-5512b31e9d03)
data "aws_cloudfront_response_headers_policy" "security_headers" {
  name = "Managed-SecurityHeadersPolicy"
}

# ------------------------------------------------------------------------------
# CloudFront Distribution
# ------------------------------------------------------------------------------

resource "aws_cloudfront_distribution" "mrap_distribution" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  default_root_object = "index.html"
  aliases             = local.cloudfront_aliases
  price_class         = var.cloudfront_price_class

  origin {
    domain_name              = aws_s3control_multi_region_access_point.mrap.domain_name
    origin_id                = "mrap_origin_id"
    origin_access_control_id = aws_cloudfront_origin_access_control.mrap_oac.id

    # S3 Multi-Region Access Point endpoints (*.accesspoint.s3-global.amazonaws.com)
    # must use custom_origin_config in CloudFront alongside the SigV4a OAC; omitting
    # this block causes the provider to send S3OriginConfig, which CloudFront rejects
    # for global MRAP domains.
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id           = "mrap_origin_id"
    allowed_methods            = ["GET", "HEAD", "OPTIONS"]
    cached_methods             = ["GET", "HEAD", "OPTIONS"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.caching_optimized.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security_headers.id
    compress                   = true
    viewer_protocol_policy     = "redirect-to-https"

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.directory_index.arn
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
      locations        = []
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.validated_cert.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  tags = {
    Environment = "production"
  }
}

